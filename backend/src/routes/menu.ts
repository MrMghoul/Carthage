import { Router, Request, Response } from 'express';
import pool from '../database';
import { requireAdmin } from '../middleware/auth';
import { MENU_CATEGORIES, parseId, parsePrice, parseText } from '../validate';

const router = Router();

// GET /api/menu — Liste les produits disponibles (filtrables par catégorie).
// Les sous-produits ont un parent_id ; un sous-produit n'apparaît que si son produit est disponible.
// ?all=1 (gérant) : inclut aussi les produits indisponibles, pour pouvoir les réactiver.
router.get('/', async (req: Request, res: Response) => {
  const category = typeof req.query.category === 'string' ? req.query.category : null;
  const all = req.query.all === '1' && res.locals.user?.is_admin === true;
  try {
    const result = await pool.query(
      `SELECT m.* FROM menu_items m
       LEFT JOIN menu_items p ON p.id = m.parent_id
       WHERE ($1::boolean OR (m.available = TRUE AND (p.id IS NULL OR p.available = TRUE)))
         AND ($2::text IS NULL OR m.category = $2)
       ORDER BY m.category, m.name`,
      [all, category]
    );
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
//   { name, price, category, description }                    produit simple
//   { ..., variants: [{ name, price? }, …] }                   produit avec ses sous-produits
//   { parent_id, name, price? }                                un sous-produit d'un produit existant
// Le prix d'un sous-produit vaut par défaut celui du produit.
router.post('/', requireAdmin, async (req: Request, res: Response) => {
  const body = req.body ?? {};
  const name = parseText(body.name, 100);
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 500) : '';

  // Sous-produit d'un produit existant : il reprend sa catégorie
  if (body.parent_id !== undefined) {
    const parentId = parseId(body.parent_id);
    const ownPrice = body.price === undefined || body.price === '' ? undefined : parsePrice(body.price);
    if (!parentId || !name || ownPrice === null) {
      return res.status(400).json({ error: 'Produit parent, nom et prix valides requis' });
    }
    try {
      const parent = await pool.query('SELECT id, price, category, kitchen, parent_id FROM menu_items WHERE id = $1', [parentId]);
      if (parent.rows.length === 0) return res.status(404).json({ error: 'Produit parent introuvable' });
      if (parent.rows[0].parent_id !== null) {
        return res.status(400).json({ error: "Un sous-produit ne peut pas avoir lui-même de sous-produits" });
      }
      const result = await pool.query(
        `INSERT INTO menu_items (name, description, price, category, kitchen, parent_id)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
        [name, description, ownPrice ?? parent.rows[0].price, parent.rows[0].category, parent.rows[0].kitchen, parentId]
      );
      return res.status(201).json(result.rows[0]);
    } catch (error) {
      console.error('[MENU] Erreur POST sous-produit:', error);
      return res.status(500).json({ error: 'Erreur serveur' });
    }
  }

  const price = parsePrice(body.price);
  const category = body.category;
  if (!name || price === null || !MENU_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Nom, prix (0 à 10 000 €) et catégorie valides requis' });
  }
  if (body.kitchen !== undefined && typeof body.kitchen !== 'boolean') {
    return res.status(400).json({ error: 'Choix « à préparer en cuisine » invalide' });
  }
  // À préparer en cuisine : par défaut tout sauf les boissons
  const kitchen: boolean = body.kitchen ?? category !== 'boissons';

  // Sous-produits créés en même temps (facultatif)
  const variants: { name: string; price: number }[] = [];
  if (body.variants !== undefined) {
    if (!Array.isArray(body.variants) || body.variants.length > 50) {
      return res.status(400).json({ error: 'Liste de sous-produits invalide (50 maximum)' });
    }
    for (const v of body.variants) {
      const vName = parseText(v?.name, 100);
      const vPrice = v?.price === undefined || v?.price === '' ? price : parsePrice(v.price);
      if (!vName || vPrice === null) {
        return res.status(400).json({ error: 'Chaque sous-produit doit avoir un nom et un prix valide' });
      }
      variants.push({ name: vName, price: vPrice });
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      'INSERT INTO menu_items (name, description, price, category, kitchen) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [name, description, price, category, kitchen]
    );
    const product = result.rows[0];
    const created = [];
    for (const v of variants) {
      const child = await client.query(
        `INSERT INTO menu_items (name, description, price, category, kitchen, parent_id)
         VALUES ($1, '', $2, $3, $4, $5) RETURNING *`,
        [v.name, v.price, category, kitchen, product.id]
      );
      created.push(child.rows[0]);
    }
    await client.query('COMMIT');
    return res.status(201).json({ ...product, variants: created });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[MENU] Erreur POST:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  } finally {
    client.release();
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
  const kitchen = typeof body.kitchen === 'boolean' ? body.kitchen : null;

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
           available = COALESCE($5, available),
           kitchen = COALESCE($6, kitchen)
       WHERE id = $7
       RETURNING *`,
      [name, description, price, category, available, kitchen, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Produit introuvable' });
    }
    // Les sous-produits suivent la catégorie et le choix « cuisine » de leur produit
    if (category !== null || kitchen !== null) {
      await pool.query(
        'UPDATE menu_items SET category = COALESCE($1, category), kitchen = COALESCE($2, kitchen) WHERE parent_id = $3',
        [category, kitchen, id]
      );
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
