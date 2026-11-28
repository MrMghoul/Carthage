import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../database';
import { requireAuth, getJwtSecret } from '../middleware/auth';
import { blockedMinutes, recordFailure, clearFailures } from '../middleware/loginLimiter';

// Durée de validité du jeton. Il est renouvelé à chaque ouverture de l'app
// (GET /api/auth/me) : on reste connecté tant qu'on l'ouvre au moins une fois par mois.
const TOKEN_LIFETIME = '30d';

const VALID_ROLES = ['serveur', 'cuisine']; // 'serveur' = Service

// Empreinte bcrypt factice : la vérification prend le même temps
// que le compte existe ou non (ne révèle pas quels noms existent)
const DUMMY_HASH = bcrypt.hashSync('compte-inexistant', 10);

const router = Router();

interface DbUser {
  id: number;
  username: string;
  roles: string[];
  is_admin: boolean;
}

const publicUser = (u: DbUser) => ({
  id: u.id,
  username: u.username,
  roles: u.roles,
  is_admin: u.is_admin,
});

const signToken = (u: DbUser) =>
  jwt.sign({ id: u.id, username: u.username }, getJwtSecret(), {
    expiresIn: TOKEN_LIFETIME,
    algorithm: 'HS256',
  });

// POST /api/auth/register — Demande de compte, à valider par un gérant
router.post('/register', async (req: Request, res: Response) => {
  const { username, password, roles } = req.body ?? {};

  if (typeof username !== 'string' || typeof password !== 'string' || !Array.isArray(roles)) {
    return res.status(400).json({ error: 'Tous les champs sont requis' });
  }
  const name = username.trim();
  if (roles.length === 0) {
    return res.status(400).json({ error: 'Sélectionnez au moins un rôle' });
  }
  if (roles.some((r: unknown) => typeof r !== 'string' || !VALID_ROLES.includes(r))) {
    return res.status(400).json({ error: 'Rôle invalide (Service ou Cuisine)' });
  }
  if (name.length < 3 || name.length > 50) {
    return res.status(400).json({ error: "Le nom d'utilisateur doit faire entre 3 et 50 caractères" });
  }
  if (password.length < 8 || password.length > 72) {
    return res.status(400).json({ error: 'Le mot de passe doit faire entre 8 et 72 caractères' });
  }

  try {
    const existing = await pool.query('SELECT id FROM users WHERE LOWER(username) = LOWER($1)', [name]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "Ce nom d'utilisateur est déjà pris" });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (username, password_hash, roles, approved, is_admin)
       VALUES ($1, $2, $3, FALSE, FALSE) RETURNING id`,
      [name, passwordHash, [...new Set(roles)]]
    );
    console.log(`[REGISTER] Demande de compte #${result.rows[0].id} « ${name} » en attente de validation`);

    return res.status(201).json({
      pending: true,
      message: 'Compte créé. Un gérant doit le valider avant votre première connexion.',
    });
  } catch (error) {
    console.error('[REGISTER] Erreur serveur:', error);
    return res.status(500).json({ error: 'Erreur serveur, réessayez plus tard' });
  }
});

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password) {
    return res.status(400).json({ error: 'Veuillez remplir tous les champs' });
  }

  const ip = req.ip ?? 'inconnue';
  const wait = blockedMinutes(ip, username);
  if (wait > 0) {
    return res.status(429).json({
      error: `Trop de tentatives. Réessayez dans ${wait} minute${wait > 1 ? 's' : ''}.`,
    });
  }

  try {
    const result = await pool.query(
      'SELECT id, username, roles, is_admin, approved, password_hash FROM users WHERE LOWER(username) = LOWER($1)',
      [username.trim()]
    );
    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password.slice(0, 72), user?.password_hash ?? DUMMY_HASH);

    if (!user || !validPassword) {
      recordFailure(ip, username);
      console.log(`[LOGIN] Échec de connexion pour « ${username.trim()} »`);
      // Même message dans les deux cas : ne révèle pas si le nom existe
      return res.status(401).json({ error: "Nom d'utilisateur ou mot de passe incorrect" });
    }

    clearFailures(ip, username);

    if (!user.approved) {
      return res.status(403).json({
        error: "Votre compte n'est pas encore validé. Demandez au gérant de l'accepter.",
      });
    }

    console.log(`[LOGIN] Connexion de « ${user.username} »`);
    return res.json({ token: signToken(user), user: publicUser(user) });
  } catch (error) {
    console.error('[LOGIN] Erreur serveur:', error);
    return res.status(500).json({ error: 'Erreur serveur, réessayez plus tard' });
  }
});

// GET /api/auth/me — Vérifie la session et renvoie un jeton renouvelé
// (appelé par l'app à l'ouverture pour rester connecté)
router.get('/me', requireAuth, (_req: Request, res: Response) => {
  const user = res.locals.user as DbUser;
  return res.json({ token: signToken(user), user: publicUser(user) });
});

export default router;
