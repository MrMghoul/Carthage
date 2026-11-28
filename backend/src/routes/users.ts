import { Router, Request, Response } from 'express';
import pool from '../database';
import { AuthUser } from '../middleware/auth';
import { parseId } from '../validate';

// Gestion des comptes par le gérant (toutes ces routes passent par requireAuth + requireAdmin)
const router = Router();

// GET /api/users — Tous les comptes, ceux en attente de validation en premier
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT id, username, roles, approved, is_admin, created_at
       FROM users ORDER BY approved ASC, created_at DESC`
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('[USERS] Erreur GET:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// PUT /api/users/:id/approve — Valider un compte en attente
router.put('/:id/approve', async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  try {
    const result = await pool.query(
      'UPDATE users SET approved = TRUE WHERE id = $1 RETURNING id, username',
      [id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Compte introuvable' });
    }
    console.log(`[USERS] Compte « ${result.rows[0].username} » validé par ${res.locals.user.username}`);
    return res.json({ message: 'Compte validé' });
  } catch (error) {
    console.error('[USERS] Erreur approve:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// DELETE /api/users/:id — Refuser une demande ou supprimer un compte
router.delete('/:id', async (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const me = res.locals.user as AuthUser;
  if (!id) return res.status(400).json({ error: 'Identifiant invalide' });
  if (id === me.id) {
    return res.status(400).json({ error: 'Vous ne pouvez pas supprimer votre propre compte' });
  }
  try {
    const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING username', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Compte introuvable' });
    }
    console.log(`[USERS] Compte « ${result.rows[0].username} » supprimé par ${me.username}`);
    return res.json({ message: 'Compte supprimé' });
  } catch (error) {
    console.error('[USERS] Erreur DELETE:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
