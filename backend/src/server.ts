import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase } from './database';
import authRoutes from './routes/auth';
import menuRoutes from './routes/menu';
import tablesRoutes from './routes/tables';
import ordersRoutes from './routes/orders';
import usersRoutes from './routes/users';
import kitchenRoutes from './routes/kitchen';
import pushRoutes from './routes/push';
import { initPush } from './push';
import { requireAuth, requireAdmin, requireRole, getJwtSecret } from './middleware/auth';
import { trackRequests, startKeepAwake } from './keepAwake';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Render place un proxy devant le serveur : nécessaire pour lire la vraie adresse IP
// (utilisée par la limite de tentatives de connexion)
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(cors());
app.use(express.json({ limit: '100kb' }));

// En-têtes de sécurité de base (l'API ne renvoie que du JSON)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// Heure du dernier appel, pour le maintien éveillé pendant les heures d'ouverture
app.use(trackRequests);

// Log chaque requête entrante
app.use((req, _res, next) => {
  console.log(`[HTTP] ${req.method} ${req.path}`);
  next();
});

// Routes publiques
app.use('/api/auth', authRoutes);

// Routes protégées : un jeton de connexion valide est obligatoire
// (les droits par rôle sont vérifiés dans chaque route)
app.use('/api/menu', requireAuth, menuRoutes);
app.use('/api/tables', requireAuth, tablesRoutes);
app.use('/api/orders', requireAuth, ordersRoutes);
app.use('/api/users', requireAuth, requireAdmin, usersRoutes);
app.use('/api/kitchen', requireAuth, requireRole('cuisine'), kitchenRoutes);
app.use('/api/push', requireAuth, pushRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Serveur Restaurant opérationnel' });
});

// JSON mal formé ou trop gros : réponse claire au lieu d'une page d'erreur
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err?.type === 'entity.parse.failed' || err?.type === 'entity.too.large') {
    return res.status(400).json({ error: 'Requête invalide' });
  }
  return next(err);
});

const start = async () => {
  try {
    // Refuse de démarrer avec une clé de signature absente ou faible
    getJwtSecret();
    await initDatabase();
    await initPush();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n🚀 ══════════════════════════════════`);
      console.log(`   Serveur Restaurant démarré`);
      console.log(`   URL : http://localhost:${PORT}`);
      console.log(`   Health : http://localhost:${PORT}/api/health`);
      console.log(`══════════════════════════════════\n`);
      startKeepAwake();
    });
  } catch (error) {
    console.error('❌ Erreur au démarrage:', error);
    process.exit(1);
  }
};

start();
