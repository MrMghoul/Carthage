import { Router, Request, Response } from 'express';
import pool from '../database';
import { requireAdmin } from '../middleware/auth';
import { MENU_CATEGORIES, parseId, parsePrice, parseText } from '../validate';

const router = Router();

// GET /api/menu — Liste les produits disponibles (filtrables par catégorie)
router.get('/', async (req: Request, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  try {
    const result = category
      ? await pool.query(
          'SELECT * FROM menu_items WHERE available = TRUE AND category = $1 ORDER BY name',
          [category]
        )
      : await pool.query('SELECT * FROM menu_items WHERE available = TRUE ORDER BY category, name');
    return res.json(result.rows);
  } catch (error) {
    console.error('[MENU] Erreur GET:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// GET /api/menu/:id — Un produit
router.get('/:id', async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  try {
    const result = await pool.query('SELECT * FROM menu_items WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit introuvable' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('[MENU] Erreur GET/:id:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/menu — Créer un produit (gérant)
router.post('/', requireAdmin, async (req: Request, res: Response) => {
  const name = parseText(req.body?.name, 100);
  const price = parsePrice(req.body?.price);
  const category = req.body?.category;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';

  if (!name || price === null || !MENU_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Nom, prix (0 à 10 000 €) et catégorie valides requis' });
  }
  try {
    const result = await pool.query(
      'INSERT INTO menu_items (name, description, price, category) VALUES ($1, $2, $3, $4) RETURNING *',
      [name, description, price, category]
    );
    return res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('[MENU] Erreur POST:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/menu/:id — Modifier un produit (gérant)
router.put('/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });

  const body = req.body ?? {};
  const name = body.name === undefined ? null : parseText(body.name, 100);
  const price = body.price === undefined ? null : parsePrice(body.price);
  const category = body.category === undefined ? null : body.category;
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : null;
  const available = typeof body.available === 'boolean' ? body.available : null;

  if (
    (body.name !== undefined && !name) ||
    (body.price !== undefined && price === null) ||
    (category !== null && !MENU_CATEGORIES.includes(category))
  ) {
    return res.status(400).json({ error: 'Nom, prix (0 à 10 000 €) ou catégorie invalide' });
  }

  try {
    const result = await pool.query(
      `UPDATE menu_items
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           price = COALESCE($3, price),
           category = COALESCE($4, category),
           available = COALESCE($5, available)
       WHERE id = $6
       RETURNING *`,
      [name, description, price, category, available, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit introuvable' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('[MENU] Erreur PUT:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// DELETE /api/menu/:id — Supprimer un produit (gérant)
router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  try {
    const result = await pool.query('DELETE FROM menu_items WHERE id = $1 RETURNING id', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit introuvable' });
    }
    return res.json({ message: 'Produit supprimé' });
  } catch (error) {
    console.error('[MENU] Erreur DELETE:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
