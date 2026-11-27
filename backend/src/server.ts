import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase } from './database';
import authRoutes from './routes/auth';
import menuRoutes from './routes/menu';
import tablesRoutes from './routes/tables';
import ordersRoutes from './routes/orders';
import { requireAuth } from './middleware/auth';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

// Log chaque requête entrante
app.use((req, _res, next) => {
  console.log(`[HTTP] ${req.method} ${req.path}`);
  next();
});

// Routes publiques
app.use('/api/auth', authRoutes);

// Routes protégées : un jeton de connexion valide est obligatoire
app.use('/api/menu', requireAuth, menuRoutes);
app.use('/api/tables', requireAuth, tablesRoutes);
app.use('/api/orders', requireAuth, ordersRoutes);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Serveur Restaurant opérationnel' });
});

const start = async () => {
  try {
    await initDatabase();
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n🚀 ══════════════════════════════════`);
      console.log(`   Serveur Restaurant démarré`);
      console.log(`   URL : http://localhost:${PORT}`);
      console.log(`   Health : http://localhost:${PORT}/api/health`);
      console.log(`══════════════════════════════════\n`);
    });
  } catch (error) {
    console.error('❌ Erreur au démarrage:', error);
    process.exit(1);
  }
};

start();

