import { Router, Request, Response } from 'express';
import pool from '../database';
import { getPublicKey, notifyTest } from '../push';

// Notifications d'un téléphone (toutes les routes passent par requireAuth)
const router = Router();

const PREFS = ['notify_kitchen', 'notify_ready_mine', 'notify_ready_all'] as const;

const parsePrefs = (body: any) => {
  const prefs: Record<string, boolean> = {};
  for (const key of PREFS) prefs[key] = body?.[key] === true;
  return prefs;
};

const validEndpoint = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 1000 && /^https:\/\//.test(value);

// GET /api/push/public-key — clé publique nécessaire au téléphone pour s'abonner
router.get('/public-key', (_req: Request, res: Response) => {
  const key = getPublicKey();
  if (!key) return res.status(503).json({ error: 'Notifications indisponibles' });
  return res.json({ publicKey: key });
});

// POST /api/push/subscription — enregistre (ou met à jour) l'abonnement de ce téléphone et ses choix
// { subscription: { endpoint, keys: { p256dh, auth } }, notify_kitchen, notify_ready_mine, notify_ready_all }
router.post('/subscription', async (req: Request, res: Response) => {
  const sub = req.body?.subscription;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!validEndpoint(sub?.endpoint) || typeof p256dh !== 'string' || typeof auth !== 'string'
      || p256dh.length > 200 || auth.length > 100) {
    return res.status(400).json({ error: 'Abonnement invalide' });
  }
  const prefs = parsePrefs(req.body);
  try {
    // Un téléphone peut changer de compte : l'abonnement suit le compte connecté
    const result = await pool.query(
      `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, notify_kitchen, notify_ready_mine, notify_ready_all)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (endpoint) DO UPDATE SET
         user_id = EXCLUDED.user_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
         notify_kitchen = EXCLUDED.notify_kitchen, notify_ready_mine = EXCLUDED.notify_ready_mine,
         notify_ready_all = EXCLUDED.notify_ready_all, updated_at = NOW()
       RETURNING notify_kitchen, notify_ready_mine, notify_ready_all`,
      [res.locals.user.id, sub.endpoint, p256dh, auth, prefs.notify_kitchen, prefs.notify_ready_mine, prefs.notify_ready_all]
    );
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('[PUSH] Erreur POST subscription:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/push/subscription/status — choix enregistrés pour ce téléphone
// (POST pour ne pas mettre l'adresse de l'abonnement dans l'URL)
router.post('/subscription/status', async (req: Request, res: Response) => {
  if (!validEndpoint(req.body?.endpoint)) return res.status(400).json({ error: 'Abonnement invalide' });
  try {
    const result = await pool.query(
      `SELECT notify_kitchen, notify_ready_mine, notify_ready_all FROM push_subscriptions
       WHERE endpoint = $1 AND user_id = $2`,
      [req.body.endpoint, res.locals.user.id]
    );
    return res.json(result.rows[0] ?? null);
  } catch (error) {
    console.error('[PUSH] Erreur status:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/push/subscription/delete — désabonne ce téléphone
router.post('/subscription/delete', async (req: Request, res: Response) => {
  if (!validEndpoint(req.body?.endpoint)) return res.status(400).json({ error: 'Abonnement invalide' });
  try {
    await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2', [
      req.body.endpoint, res.locals.user.id,
    ]);
    return res.json({ ok: true });
  } catch (error) {
    console.error('[PUSH] Erreur delete:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

// POST /api/push/test — envoie une notification d'essai à ce téléphone
router.post('/test', async (req: Request, res: Response) => {
  if (!validEndpoint(req.body?.endpoint)) return res.status(400).json({ error: 'Abonnement invalide' });
  try {
    const sub = (await pool.query(
      'SELECT id FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2',
      [req.body.endpoint, res.locals.user.id]
    )).rows[0];
    if (!sub) return res.status(404).json({ error: "Ce téléphone n'est pas abonné" });
    await notifyTest(sub.id);
    return res.json({ ok: true });
  } catch (error) {
    console.error('[PUSH] Erreur test:', error);
    return res.status(500).json({ error: 'Erreur serveur' });
  }
});

export default router;
