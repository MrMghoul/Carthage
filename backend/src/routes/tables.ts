import { Router, Request, Response } from 'express';
import pool from '../database';
import { requireAdmin } from '../middleware/auth';
import { parseId, parseText } from '../validate';

const router = Router();

const parseCapacity = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 50 ? n : null;
};

// GET /api/tables
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT * FROM tables ORDER BY number');
    return res.json(result.rows);
  } catch (error) {
    console.error('[TABLES] Erreur GET:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/tables — Créer une table (gérant)
router.post('/', requireAdmin, async (req: Request, res: Response) => {
  const number = parseText(req.body?.number, 20);
  const capacity = req.body?.capacity === undefined ? 4 : parseCapacity(req.body.capacity);
  if (!number) {
    return res.status(400).json({ error: 'Le numéro de table est requis (20 caractères max)' });
  }
  if (capacity === null) {
    return res.status(400).json({ error: 'Nombre de places invalide (1 à 50)' });
  }
  try {
    const result = await pool.query(
      'INSERT INTO tables (number, capacity) VALUES ($1, $2) RETURNING *',
      [number, capacity]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error: any) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Ce numéro de table existe déjà' });
    }
    console.error('[TABLES] Erreur POST:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/tables/:id — Modifier une table (gérant)
router.put('/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });

  const body = req.body ?? {};
  const number = body.number === undefined ? null : parseText(body.number, 20);
  const capacity = body.capacity === undefined ? null : parseCapacity(body.capacity);
  if ((body.number !== undefined && !number) || (body.capacity !== undefined && capacity === null)) {
    return res.status(400).json({ error: 'Numéro ou nombre de places invalide' });
  }

  try {
    const result = await pool.query(
      `UPDATE tables
       SET number   = COALESCE($1, number),
           capacity = COALESCE($2, capacity)
       WHERE id = $3 RETURNING *`,
      [number, capacity, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Table introuvable' });
    }
    return res.json(result.rows[0]);
  } catch (error: any) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Ce numéro de table existe déjà' });
    }
    console.error('[TABLES] Erreur PUT:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// DELETE /api/tables/:id — Supprimer une table (gérant)
router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  try {
    const result = await pool.query('DELETE FROM tables WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Table introuvable' });
    }
    return res.json({ message: 'Table supprimée' });
  } catch (error) {
    console.error('[TABLES] Erreur DELETE:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
