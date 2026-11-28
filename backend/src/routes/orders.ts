import { Router, Request, Response } from 'express';
import pool from '../database';
import { requireRole } from '../middleware/auth';
import { parseId } from '../validate';

const router = Router();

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

  // Regroupe les quantités par produit et vérifie chaque ligne
  const quantities = new Map<number, number>();
  for (const item of rawItems) {
    const id = parseId(item?.id);
    const quantity = Number(item?.quantity);
    if (!id || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      return res.status(400).json({ error: `Produit ou quantité invalide (1 à ${MAX_QUANTITY})` });
    }
    quantities.set(id, (quantities.get(id) ?? 0) + quantity);
  }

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

    // Prix et noms officiels du menu
    const menuResult = await client.query(
      'SELECT id, name, price FROM menu_items WHERE id = ANY($1::int[]) AND available = TRUE',
      [[...quantities.keys()]]
    );
    if (menuResult.rows.length !== quantities.size) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: "Un produit n'existe plus ou n'est plus disponible, rechargez le menu" });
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

    for (const product of menuResult.rows) {
      const quantity = quantities.get(product.id)!;
      // Même produit au même prix déjà commandé : on augmente la quantité
      const updated = await client.query(
        `UPDATE order_items SET quantity = quantity + $1
         WHERE order_id = $2 AND menu_item_id = $3 AND price = $4
         RETURNING id`,
        [quantity, order.id, product.id, product.price]
      );
      if (updated.rows.length === 0) {
        await client.query(
          `INSERT INTO order_items (order_id, menu_item_id, name, price, quantity)
           VALUES ($1, $2, $3, $4, $5)`,
          [order.id, product.id, product.name, product.price, quantity]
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

    const order = orderResult.rows[0];
    const itemsResult = await pool.query(
      `SELECT * FROM order_items WHERE order_id = $1 ORDER BY id`,
      [order.id]
    );
    return res.json({ ...order, items: itemsResult.rows });
  } catch (error) {
    console.error('[ORDERS] Erreur GET table:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /api/orders/all — Toutes les commandes en cours (cuisine, et état des tables pour le service)
router.get('/all', requireRole('serveur', 'cuisine'), async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT o.*, t.number AS table_number,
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
