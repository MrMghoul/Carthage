import { Router, Request, Response } from 'express';
import { PoolClient } from 'pg';
import pool from '../database';
import { parseId } from '../validate';
import { notifyDishesReady } from '../push';

// Écran Cuisine (toutes les routes passent par requireAuth + requireRole('cuisine'))
const router = Router();

const STATUSES = ['a_faire', 'en_preparation', 'pret'];
const RECENT_MINUTES = 30; // bons terminés gardés dans « Prêts récemment »

// Un bon est terminé quand tous ses plats sont prêts ; sinon il revient dans les bons en cours
const refreshTicket = async (db: PoolClient, ticketId: number) => {
  await db.query(
    `UPDATE kitchen_tickets t SET done_at = CASE
       WHEN NOT EXISTS (
         SELECT 1 FROM order_items i WHERE i.ticket_id = t.id AND i.kitchen_status <> 'pret'
       ) THEN COALESCE(t.done_at, NOW())
       ELSE NULL END
     WHERE t.id = $1`,
    [ticketId]
  );
};

// GET /api/kitchen/tickets — bons en cours (du plus ancien au plus récent) et prêts récemment.
// age_seconds (ancienneté du bon) est calculé par la base : pas de décalage d'heure possible.
router.get('/tickets', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT t.id, t.is_addition, t.created_at, t.done_at, tb.number AS table_number,
              EXTRACT(EPOCH FROM (LOCALTIMESTAMP - t.created_at))::int AS age_seconds,
              json_agg(json_build_object(
                'id', i.id, 'name', i.name, 'quantity', i.quantity,
                'note', i.note, 'status', i.kitchen_status
              ) ORDER BY i.id) AS items
       FROM kitchen_tickets t
       JOIN orders o ON o.id = t.order_id
       JOIN tables tb ON tb.id = t.table_id
       JOIN order_items i ON i.ticket_id = t.id
       WHERE o.status <> 'annulé'
         AND (t.done_at IS NULL OR t.done_at > NOW() - make_interval(mins => $1))
       GROUP BY t.id, tb.number, t.created_at
       ORDER BY t.created_at ASC`,
      [RECENT_MINUTES]
    );
    const active = result.rows.filter(t => t.done_at === null);
    const recent = result.rows
      .filter(t => t.done_at !== null)
      .sort((a, b) => new Date(b.done_at).getTime() - new Date(a.done_at).getTime())
      .slice(0, 10);
    return res.json({ active, recent });
  } catch (error) {
    console.error('[KITCHEN] Erreur GET tickets:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/kitchen/items/:id/status — statut d'un plat : a_faire, en_preparation ou pret
router.put('/items/:id/status', async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const status = req.body?.status;
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  if (!STATUSES.includes(status)) return res.status(400).json({ error: 'Statut invalide' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE order_items
       SET kitchen_status = $1::varchar,
           ready_at = CASE WHEN $1::varchar = 'pret' THEN COALESCE(ready_at, NOW()) ELSE NULL END
       WHERE id = $2 AND ticket_id IS NOT NULL
       RETURNING ticket_id, order_id`,
      [status, id]
    );
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Plat introuvable en cuisine' });
    }
    await refreshTicket(client, result.rows[0].ticket_id);
    await client.query('COMMIT');
    if (status === 'pret') notifyDishesReady(result.rows[0].order_id);
    return res.json({ id, status });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[KITCHEN] Erreur PUT item status:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    client.release();
  }
});

// PUT /api/kitchen/tickets/:id/ready — « Tout prêt » : tous les plats du bon sont prêts
router.put('/tickets/:id/ready', async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE order_items SET kitchen_status = 'pret', ready_at = COALESCE(ready_at, NOW())
       WHERE ticket_id = $1 RETURNING id, order_id`,
      [id]
    );
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Bon introuvable' });
    }
    await refreshTicket(client, id);
    await client.query('COMMIT');
    notifyDishesReady(result.rows[0].order_id);
    return res.json({ id, done: true });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[KITCHEN] Erreur PUT ticket ready:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    client.release();
  }
});

// PUT /api/kitchen/tickets/:id/reopen — annuler « Tout prêt » (erreur) : le bon revient en préparation
router.put('/tickets/:id/reopen', async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE order_items SET kitchen_status = 'en_preparation', ready_at = NULL
       WHERE ticket_id = $1 RETURNING id`,
      [id]
    );
    if (result.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Bon introuvable' });
    }
    await refreshTicket(client, id);
    await client.query('COMMIT');
    return res.json({ id, done: false });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[KITCHEN] Erreur PUT ticket reopen:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    client.release();
  }
});

export default router;
