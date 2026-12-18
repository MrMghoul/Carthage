import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Vérifie le certificat du serveur de base de données (Neon)
  ssl: { rejectUnauthorized: true },
});

export const initDatabase = async (): Promise<void> => {
  // Créer la table avec le nouveau schéma (roles = tableau)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(100) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      roles TEXT[] NOT NULL DEFAULT '{serveur}',
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Validation des comptes par un gérant.
  // Les comptes qui existaient avant restent validés ; les nouveaux sont en attente.
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS approved BOOLEAN NOT NULL DEFAULT TRUE;`);
  await pool.query(`ALTER TABLE users ALTER COLUMN approved SET DEFAULT FALSE;`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      description TEXT,
      price DECIMAL(10,2) NOT NULL,
      category VARCHAR(50) NOT NULL,
      available BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Sous-produits : un produit (ex. « Soda ») peut avoir des choix (« Coca », « Oasis »…).
  // Supprimer le produit supprime ses choix.
  await pool.query(
    `ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS parent_id INT REFERENCES menu_items(id) ON DELETE CASCADE;`
  );

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tables (
      id SERIAL PRIMARY KEY,
      number VARCHAR(20) UNIQUE NOT NULL,
      capacity INT NOT NULL DEFAULT 4,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      table_id INT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      status VARCHAR(20) NOT NULL DEFAULT 'en_cours',
      total DECIMAL(10,2) NOT NULL DEFAULT 0,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      menu_item_id INT,
      name VARCHAR(100) NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      quantity INT NOT NULL
    );
  `);

  // Paiements d'une commande : une addition peut être réglée en plusieurs fois
  // (chaque personne paie sa part)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS payments (
      id SERIAL PRIMARY KEY,
      order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
      created_by INT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  // Paiement par plats : combien d'exemplaires de chaque ligne sont déjà payés,
  // et ce qu'un paiement a réglé (ex. « 1x Couscous agneau »)
  await pool.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS paid_quantity INT NOT NULL DEFAULT 0;`);
  await pool.query(`ALTER TABLE payments ADD COLUMN IF NOT EXISTS description TEXT;`);

  // ── Cuisine ──
  // Un produit est « à préparer en cuisine » ou non (boissons, pâtisseries prêtes…).
  // Produits existants : tout sauf les boissons part en cuisine.
  await pool.query(`ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS kitchen BOOLEAN;`);
  await pool.query(`UPDATE menu_items SET kitchen = (category <> 'boissons') WHERE kitchen IS NULL;`);
  await pool.query(`ALTER TABLE menu_items ALTER COLUMN kitchen SET DEFAULT TRUE;`);
  await pool.query(`ALTER TABLE menu_items ALTER COLUMN kitchen SET NOT NULL;`);

  // Un « bon » de cuisine = un envoi de plats pour une table (le premier, puis chaque ajout)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS kitchen_tickets (
      id SERIAL PRIMARY KEY,
      order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      table_id INT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
      is_addition BOOLEAN NOT NULL DEFAULT FALSE,
      created_by INT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      done_at TIMESTAMP
    );
  `);

  // Chaque plat commandé : sa note (« sans piment »), son bon et son statut en cuisine
  // (a_faire → en_preparation → pret). Les plats hors cuisine n'ont ni bon ni statut.
  await pool.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS note TEXT;`);
  await pool.query(
    `ALTER TABLE order_items ADD COLUMN IF NOT EXISTS ticket_id INT REFERENCES kitchen_tickets(id) ON DELETE SET NULL;`
  );
  await pool.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS kitchen_status VARCHAR(20);`);
  await pool.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS ready_at TIMESTAMP;`);
  // Dernière fois qu'un serveur a ouvert la table : efface le badge « plats prêts »
  await pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS ready_seen_at TIMESTAMP;`);

  // ── Notifications ──
  // Réglages de l'application (ex. clés des notifications, générées au premier démarrage)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key VARCHAR(100) PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  // Un abonnement = un téléphone, avec ses choix (tout est désactivé au départ)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      notify_kitchen BOOLEAN NOT NULL DEFAULT FALSE,
      notify_ready_mine BOOLEAN NOT NULL DEFAULT FALSE,
      notify_ready_all BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );
  `);

  console.log('Base de données initialisée');
};

export default pool;
