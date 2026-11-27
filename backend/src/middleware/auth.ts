import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  id: number;
  username: string;
  roles: string[];
}

// Vérifie le jeton JWT envoyé dans l'en-tête "Authorization: Bearer <token>".
// Refuse la requête (401) si le jeton est absent, invalide ou expiré.
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Connexion requise' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    console.error('[AUTH] JWT_SECRET non défini');
    return res.status(500).json({ error: 'Erreur serveur' });
  }

  try {
    const payload = jwt.verify(header.slice('Bearer '.length), secret) as AuthUser;
    res.locals.user = { id: payload.id, username: payload.username, roles: payload.roles };
    return next();
  } catch {
    return res.status(401).json({ error: 'Session expirée, reconnectez-vous' });
  }
};
