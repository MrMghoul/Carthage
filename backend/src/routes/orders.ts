import { Router, Request, Response } from 'express';
import { Pool, PoolClient } from 'pg';
import pool from '../database';
import { requireRole } from '../middleware/auth';
import { parseId, parsePrice } from '../validate';
import { notifyNewTicket } from '../push';

const router = Router();

// Montants en centimes pour éviter les erreurs d'arrondi (0,1 + 0,2…)
const toCents = (value: string | number) => Math.round(Number(value) * 100);

// Commande avec ses produits, ses paiements, le déjà payé et le reste à payer
const orderWithPayments = async (db: Pool | PoolClient, order: any) => {
  const [items, payments] = await Promise.all([
    db.query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [order.id]),
    db.query(
      'SELECT id, amount, description, created_at FROM payments WHERE order_id = $1 ORDER BY created_at, id',
      [order.id]
    ),
  ]);
  const paidCents = payments.rows.reduce((sum, p) => sum + toCents(p.amount), 0);
  return {
    ...order,
    items: items.rows,
    payments: payments.rows,
    paid: (paidCents / 100).toFixed(2),
    remaining: (Math.max(0, toCents(order.total) - paidCents) / 100).toFixed(2),
  };
};

const MAX_QUANTITY = 50;
// Statuts qu'un membre du service peut donner à une commande
const CLOSING_STATUSES = ['payé', 'annulé'];

// POST /api/orders — Ajouter des produits à la commande en cours d'une table
// (la commande est créée si la table n'en a pas encore).
// Le nom et le prix viennent du menu en base, jamais de l'app.
router.post('/', requireRole('serveur'), async (req: Request, res: Response) => {
  const tableId = parseId(req.body?.tableId);
  const rawItems = req.body?.items;

  if (!tableId || !Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) {
    return res.status(400).json({ error: 'Table et produits requis' });
  }

  // Regroupe les quantités par produit et par note, et vérifie chaque ligne
  const lines = new Map<string, { id: number; note: string | null; quantity: number }>();
  for (const item of rawItems) {
    const id = parseId(item?.id);
    const quantity = Number(item?.quantity);
    if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return res.status(400).json({ error: `Produit ou quantité invalide (1 à ${MAX_QUANTITY})` });
    }
    if (item?.note !== undefined && item.note !== null && typeof item.note !== 'string') {
      return res.status(400).json({ error: 'Note invalide' });
    }
    const note = typeof item?.note === 'string' && item.note.trim() ? item.note.trim().slice(0, 200) : null;
    const key = `${id}|${note ?? ''}`;
    const line = lines.get(key);
    if (line) line.quantity += quantity;
    else lines.set(key, { id, note, quantity });
  }
  const productIds = [...new Set([...lines.values()].map(l => l.id))];

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verrouille la table : deux serveurs qui ajoutent en même temps
    // ne créent pas deux commandes séparées
    const tableResult = await client.query('SELECT id FROM tables WHERE id = $1 FOR UPDATE', [tableId]);
    if (tableResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Table introuvable' });
    }

    // Prix et noms officiels du menu. Un sous-produit est nommé « Produit (choix) », ex. « Soda (Coca) »,
    // et va en cuisine si son produit y va.
    const menuResult = await client.query(
      `SELECT m.id, m.price,
              CASE WHEN p.id IS NULL THEN m.name ELSE p.name || ' (' || m.name || ')' END AS name,
              COALESCE(p.kitchen, m.kitchen) AS kitchen,
              (SELECT COUNT(*)::int FROM menu_items c WHERE c.parent_id = m.id AND c.available) AS choices
       FROM menu_items m
       LEFT JOIN menu_items p ON p.id = m.parent_id
       WHERE m.id = ANY($1::int[]) AND m.available = TRUE AND (p.id IS NULL OR p.available = TRUE)`,
      [productIds]
    );
    if (menuResult.rows.length !== productIds.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: "Un produit n'existe plus ou n'est plus disponible, rechargez le menu" });
    }
    const needsChoice = menuResult.rows.find(row => row.choices > 0);
    if (needsChoice) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Choisissez une variante pour « ${needsChoice.name} »` });
    }

    // Commande en cours de la table, sinon nouvelle commande
    const existing = await client.query(
      `SELECT * FROM orders WHERE table_id = $1 AND status = 'en_cours' ORDER BY created_at DESC LIMIT 1`,
      [tableId]
    );
    const isNewOrder = existing.rows.length === 0;
    const order = isNewOrder
      ? (await client.query(`INSERT INTO orders (table_id, total) VALUES ($1, 0) RETURNING *`, [tableId])).rows[0]
      : existing.rows[0];

    const products = new Map<number, any>(menuResult.rows.map(p => [p.id, p]));

    // Les plats à préparer partent en cuisine sur un nouveau bon (« ajout » si la table a déjà commandé)
    let ticketId: number | null = null;
    if ([...lines.values()].some(l => products.get(l.id).kitchen)) {
      const previous = await client.query('SELECT 1 FROM kitchen_tickets WHERE order_id = $1 LIMIT 1', [order.id]);
      const ticket = await client.query(
        `INSERT INTO kitchen_tickets (order_id, table_id, is_addition, created_by)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [order.id, tableId, previous.rows.length > 0, res.locals.user.id]
      );
      ticketId = ticket.rows[0].id;
    }

    for (const line of lines.values()) {
      const product = products.get(line.id);
      if (product.kitchen) {
        // Plat de cuisine : toujours une nouvelle ligne, rattachée au bon
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, name, price, quantity, note, ticket_id, kitchen_status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'a_faire')`,
          [order.id, product.id, product.name, product.price, line.quantity, line.note, ticketId]
        );
        continue;
      }
      // Hors cuisine : même produit, même prix et même note déjà commandés → on augmente la quantité
      const updated = await client.query(
        `UPDATE order_items SET quantity = quantity + $1
         WHERE order_id = $2 AND menu_item_id = $3 AND price = $4
           AND ticket_id IS NULL AND note IS NOT DISTINCT FROM $5
         RETURNING id`,
        [line.quantity, order.id, product.id, product.price, line.note]
      );
      if (updated.rows.length === 0) {
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, name, price, quantity, note)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [order.id, product.id, product.name, product.price, line.quantity, line.note]
        );
      }
    }

    // Recalcule le total à partir de tous les produits de la commande
    const totalResult = await client.query(
      `UPDATE orders SET total = (
         SELECT COALESCE(SUM(price * quantity), 0) FROM order_items WHERE order_id = $1
       ) WHERE id = $1 RETURNING *`,
      [order.id]
    );
    const itemsResult = await client.query(
      `SELECT * FROM order_items WHERE order_id = $1 ORDER BY id`,
      [order.id]
    );

    await client.query('COMMIT');
    if (ticketId) notifyNewTicket(ticketId);
    const saved = totalResult.rows[0];
    console.log(
      `[ORDERS] Commande #${saved.id} ${isNewOrder ? 'créée' : 'complétée'} pour la table ${tableId} — total ${saved.total} €`
    );

    return res.status(isNewOrder ? 201 : 200).json({ ...saved, items: itemsResult.rows, created: isNewOrder });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[ORDERS] Erreur POST:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    client.release();
  }
});

// GET /api/orders/table/:tableId — Commande en cours d'une table
router.get('/table/:tableId', requireRole('serveur'), async (req: Request, res: Response) => {
  const tableId = parseId(req.params.tableId);
  if (!tableId) return res.status(400).json({ error: 'Identifiant invalide' });

  try {
    const orderResult = await pool.query(
      `SELECT * FROM orders WHERE table_id = $1 AND status = 'en_cours' ORDER BY created_at DESC LIMIT 1`,
      [tableId]
    );
    if (orderResult.rows.length === 0) {
      return res.json(null);
    }

    return res.json(await orderWithPayments(pool, orderResult.rows[0]));
  } catch (error) {
    console.error('[ORDERS] Erreur GET table:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/orders/table/:tableId/payments — Encaisser une partie de l'addition.
// Deux façons :
//   { amount: 20 }                              montant libre
//   { items: [{ id: <ligne>, quantity: 1 }] }   plats précis : le montant vient des prix en base
// La table est libérée quand tout est payé.
router.post('/table/:tableId/payments', requireRole('serveur'), async (req: Request, res: Response) => {
  const tableId = parseId(req.params.tableId);
  if (!tableId) return res.status(400).json({ error: 'Identifiant invalide' });

  // Plats sélectionnés (id de ligne de commande → nombre à encaisser)
  const rawItems = req.body?.items;
  const byItem = new Map<number, number>();
  if (rawItems !== undefined) {
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) {
      return res.status(400).json({ error: 'Sélectionnez au moins un plat' });
    }
    for (const item of rawItems) {
      const id = parseId(item?.id);
      const quantity = Number(item?.quantity);
      if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
        return res.status(400).json({ error: 'Plat ou quantité invalide' });
      }
      byItem.set(id, (byItem.get(id) ?? 0) + quantity);
    }
  }
  let amount = byItem.size > 0 ? 0 : parsePrice(req.body?.amount);
  if (byItem.size === 0 && (amount === null || amount <= 0)) {
    return res.status(400).json({ error: 'Montant invalide' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verrouille la commande : deux encaissements simultanés ne dépassent pas le total
    const orderResult = await client.query(
      `SELECT * FROM orders WHERE table_id = $1 AND status = 'en_cours'
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [tableId]
    );
    if (orderResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Aucune commande en cours pour cette table' });
    }
    const order = orderResult.rows[0];

    // Paiement par plats : vérifie chaque ligne et calcule le montant à partir des prix enregistrés
    let description: string | null = null;
    if (byItem.size > 0) {
      const lines = await client.query(
        `SELECT id, name, price, quantity, paid_quantity FROM order_items
         WHERE order_id = $1 AND id = ANY($2::int[])`,
        [order.id, [...byItem.keys()]]
      );
      if (lines.rows.length !== byItem.size) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: "Un plat sélectionné n'est pas sur cette table, rechargez" });
      }
      let cents = 0;
      const labels: string[] = [];
      for (const line of lines.rows) {
        const qty = byItem.get(line.id)!;
        const unpaid = line.quantity - line.paid_quantity;
        if (qty > unpaid) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            error:
              unpaid <= 0
                ? `« ${line.name} » est déjà payé, rechargez`
                : `Il ne reste que ${unpaid} « ${line.name} » à payer`,
          });
        }
        cents += toCents(line.price) * qty;
        labels.push(`${qty}x ${line.name}`);
      }
      amount = cents / 100;
      description = labels.join(', ').slice(0, 500);
    }
    const amountCents = toCents(amount!);

    const paidResult = await client.query(
      'SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE order_id = $1',
      [order.id]
    );
    const remaining = toCents(order.total) - toCents(paidResult.rows[0].paid);
    if (amountCents > remaining) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `Le montant dépasse le reste à payer (${(remaining / 100).toFixed(2).replace('.', ',')} €)`,
      });
    }

    for (const [id, qty] of byItem) {
      await client.query(
        'UPDATE order_items SET paid_quantity = paid_quantity + $1 WHERE id = $2',
        [qty, id]
      );
    }
    await client.query(
      'INSERT INTO payments (order_id, amount, description, created_by) VALUES ($1, $2, $3, $4)',
      [order.id, amount, description, res.locals.user.id]
    );

    // Tout est payé : la commande est clôturée et la table libérée
    const closed = amountCents === remaining;
    if (closed) {
      await client.query(`UPDATE orders SET status = 'payé' WHERE id = $1`, [order.id]);
      await client.query('UPDATE order_items SET paid_quantity = quantity WHERE order_id = $1', [order.id]);
    }

    const updated = await orderWithPayments(client, { ...order, status: closed ? 'payé' : order.status });
    await client.query('COMMIT');
    console.log(
      `[ORDERS] Paiement de ${(amountCents / 100).toFixed(2)} € sur la commande #${order.id}` +
        (closed ? ' — addition réglée' : ` — reste ${updated.remaining} €`)
    );
    return res.status(201).json({ ...updated, closed });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[ORDERS] Erreur POST payments:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    client.release();
  }
});

// Badge « plats prêts » : un plat prêt compte s'il est devenu prêt depuis la dernière ouverture
// de la table par un serveur, et depuis moins de READY_BADGE_MINUTES.
const READY_BADGE_MINUTES = 10;

// GET /api/orders/all — Toutes les commandes en cours (cuisine, et état des tables pour le service)
router.get('/all', requireRole('serveur', 'cuisine'), async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT o.*, t.number AS table_number,
        (SELECT COALESCE(SUM(r.quantity), 0)::int FROM order_items r
          WHERE r.order_id = o.id AND r.kitchen_status = 'pret'
            AND r.ready_at > LOCALTIMESTAMP - make_interval(mins => ${READY_BADGE_MINUTES})
            AND (o.ready_seen_at IS NULL OR r.ready_at > o.ready_seen_at)) AS ready_count,
        json_agg(json_build_object(
          'id', oi.id, 'name', oi.name, 'price', oi.price, 'quantity', oi.quantity
        )) AS items
      FROM orders o
      JOIN tables t ON o.table_id = t.id
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.status = 'en_cours'
      GROUP BY o.id, t.number
      ORDER BY o.created_at ASC
    `);
    return res.json(result.rows);
  } catch (error) {
    console.error('[ORDERS] Erreur GET all:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/orders/table/:tableId/seen — Un serveur a ouvert la table : le badge « plats prêts » s'efface
router.put('/table/:tableId/seen', requireRole('serveur'), async (req: Request, res: Response) => {
  const tableId = parseId(req.params.tableId);
  if (!tableId) return res.status(400).json({ error: 'Identifiant invalide' });
  try {
    await pool.query(
      `UPDATE orders SET ready_seen_at = LOCALTIMESTAMP WHERE table_id = $1 AND status = 'en_cours'`,
      [tableId]
    );
    return res.json({ ok: true });
  } catch (error) {
    console.error('[ORDERS] Erreur PUT seen:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/orders/table/:tableId/status — Clôturer la commande en cours d'une table (payée ou annulée)
router.put('/table/:tableId/status', requireRole('serveur'), async (req: Request, res: Response) => {
  const tableId = parseId(req.params.tableId);
  const status = req.body?.status;
  if (!tableId) return res.status(400).json({ error: 'Identifiant invalide' });
  if (!CLOSING_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Statut invalide' });
  }

  try {
    const updateResult = await pool.query(
      `UPDATE orders SET status = $1
       WHERE id = (
         SELECT id FROM orders WHERE table_id = $2 AND status = 'en_cours'
         ORDER BY created_at DESC LIMIT 1
       )
       RETURNING *`,
      [status, tableId]
    );
    if (updateResult.rows.length === 0) {
      return res.status(404).json({ error: 'Aucune commande en cours pour cette table' });
    }
    console.log(`[ORDERS] Commande #${updateResult.rows[0].id} : ${status}`);
    return res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('[ORDERS] Erreur PUT table/:tableId/status:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/orders/:id/status — Changer le statut d'une commande
router.put('/:id/status', requireRole('serveur'), async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const status = req.body?.status;
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  if (![...CLOSING_STATUSES, 'en_cours'].includes(status)) {
    return res.status(400).json({ error: 'Statut invalide' });
  }
  try {
    const result = await pool.query(
      `UPDATE orders SET status = $1 WHERE id = $2 RETURNING *`,
      [status, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Commande introuvable' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('[ORDERS] Erreur PUT status:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
