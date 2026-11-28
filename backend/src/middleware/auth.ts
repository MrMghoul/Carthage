import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import pool from '../database';

export interface AuthUser {
  id: number;
  username: string;
  roles: string[];      // 'serveur' (Service) et/ou 'cuisine'
  is_admin: boolean;    // gérant : valide les comptes, gère le menu et les tables
}

// Clé de signature des jetons : refuse une clé absente, courte ou laissée à sa valeur d'exemple
export const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET ?? '';
  if (secret.length < 32 || /change|exemple|example|secret/i.test(secret)) {
    throw new Error(
      'JWT_SECRET absent ou trop faible : mettez une longue valeur aléatoire (au moins 32 caractères)'
    );
  }
  return secret;
};

// Vérifie le jeton "Authorization: Bearer <token>", puis relit le compte en base :
// un compte supprimé ou pas encore validé est refusé même avec un jeton encore valable,
// et les rôles utilisés sont toujours ceux de la base.
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Connexion requise' });
  }

  let payload: { id: number };
  try {
    payload = jwt.verify(header.slice('Bearer '.length), getJwtSecret(), {
      algorithms: ['HS256'],
    }) as { id: number };
  } catch {
    return res.status(401).json({ error: 'Session expirée, reconnectez-vous' });
  }

  try {
    const result = await pool.query(
      'SELECT id, username, roles, is_admin, approved FROM users WHERE id = $1',
      [payload.id]
    );
    const user = result.rows[0];
    if (!user || !user.approved) {
      return res.status(401).json({ error: 'Compte introuvable ou non validé, reconnectez-vous' });
    }
    res.locals.user = {
      id: user.id,
      username: user.username,
      roles: user.roles,
      is_admin: user.is_admin,
    } as AuthUser;
    return next();
  } catch (error) {
    console.error('[AUTH] Erreur de vérification du compte:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
};

// Autorise le gérant, ou un compte ayant l'un des rôles donnés
export const requireRole = (...roles: string[]) =>
  (_req: Request, res: Response, next: NextFunction) => {
    const user = res.locals.user as AuthUser | undefined;
    if (user && (user.is_admin || user.roles.some(r => roles.includes(r)))) {
      return next();
    }
    return res.status(403).json({ error: "Vous n'avez pas accès à cette action" });
  };

// Réservé au gérant
export const requireAdmin = (_req: Request, res: Response, next: NextFunction) => {
  const user = res.locals.user as AuthUser | undefined;
  if (user?.is_admin) return next();
  return res.status(403).json({ error: 'Réservé au gérant' });
};
