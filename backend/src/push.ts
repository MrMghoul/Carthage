import webpush from 'web-push';
import pool from './database';

// Notifications sur les téléphones (Web Push : iPhone iOS 16.4+ avec l'app sur l'écran
// d'accueil, Android avec Chrome). Chaque téléphone choisit ce qu'il reçoit.

// Identité de l'expéditeur demandée par les services de notification (Apple, Google…)
const SUBJECT = 'https://carthage.onrender.com';

let publicKey: string | null = null;

// Clés de signature : générées une seule fois puis gardées dans la base
export const initPush = async (): Promise<void> => {
  const rows = (await pool.query(
    `SELECT key, value FROM app_settings WHERE key IN ('vapid_public', 'vapid_private')`
  )).rows;
  let pub = rows.find(r => r.key === 'vapid_public')?.value;
  let priv = rows.find(r => r.key === 'vapid_private')?.value;
  if (!pub || !priv) {
    const keys = webpush.generateVAPIDKeys();
    await pool.query(
      `INSERT INTO app_settings (key, value) VALUES ('vapid_public', $1), ('vapid_private', $2)
       ON CONFLICT (key) DO NOTHING`,
      [keys.publicKey, keys.privateKey]
    );
    // Relit, au cas où un autre démarrage les aurait créées en même temps
    const again = (await pool.query(
      `SELECT key, value FROM app_settings WHERE key IN ('vapid_public', 'vapid_private')`
    )).rows;
    pub = again.find(r => r.key === 'vapid_public')!.value;
    priv = again.find(r => r.key === 'vapid_private')!.value;
    console.log('[PUSH] Clés de notification créées');
  }
  webpush.setVapidDetails(SUBJECT, pub!, priv!);
  publicKey = pub!;
};

export const getPublicKey = () => publicKey;

export interface PushMessage {
  title: string;
  body: string;
  group?: string; // les notifications d'un même groupe se remplacent (une seule reste affichée)
  kind?: 'kitchen' | 'ready' | 'test'; // permet à l'app ouverte de réagir (sonnerie cuisine)
  ticketId?: number;
}

// Nombre d'envois par alerte. Essayé à 3 (pour faire sonner plusieurs fois) : sur iPhone,
// chaque envoi affiche une nouvelle bannière, jugé gênant → une seule fois.
const ALERT_REPEATS = 1;
const ALERT_INTERVAL_MS = 2500;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type Sub = { id: number; endpoint: string; p256dh: string; auth: string };

// Envoie une fois à chaque abonnement ; renvoie ceux qui ont reçu.
// Supprime ceux qui n'existent plus (téléphone désabonné ou app supprimée).
const sendOnce = async (subs: Sub[], msg: PushMessage): Promise<Sub[]> => {
  const payload = JSON.stringify(msg);
  const delivered: Sub[] = [];
  await Promise.all(subs.map(async sub => {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        payload,
        { TTL: 120, urgency: 'high' }
      );
      delivered.push(sub);
    } catch (error: any) {
      if (error?.statusCode === 404 || error?.statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]).catch(() => {});
      } else {
        console.error('[PUSH] Envoi échoué :', error?.statusCode ?? '', error?.body ?? error?.message ?? error);
      }
    }
  }));
  return delivered;
};

// repeats > 1 : alerte renvoyée plusieurs fois (aux seuls téléphones qui ont bien reçu)
const sendTo = async (subs: Sub[], msg: PushMessage, repeats = 1) => {
  if (!publicKey || subs.length === 0) return;
  let targets = subs;
  for (let i = 0; i < repeats && targets.length > 0; i++) {
    if (i > 0) await sleep(ALERT_INTERVAL_MS);
    targets = await sendOnce(targets, msg);
  }
};

// Ne bloque jamais la requête en cours : l'envoi se fait en arrière-plan
const inBackground = (task: () => Promise<void>) => {
  task().catch(error => console.error('[PUSH] Erreur :', error));
};

// Nouveau bon en cuisine → téléphones « Nouveaux bons » des comptes Cuisine (ou gérants)
export const notifyNewTicket = (ticketId: number) => inBackground(async () => {
  const ticket = (await pool.query(
    `SELECT t.is_addition, tb.number AS table_number,
            COALESCE(SUM(i.quantity), 0)::int AS dishes
     FROM kitchen_tickets t
     JOIN tables tb ON tb.id = t.table_id
     LEFT JOIN order_items i ON i.ticket_id = t.id
     WHERE t.id = $1
     GROUP BY t.id, tb.number`,
    [ticketId]
  )).rows[0];
  if (!ticket) return;
  const subs = (await pool.query(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s
     JOIN users u ON u.id = s.user_id
     WHERE s.notify_kitchen AND u.approved AND ('cuisine' = ANY(u.roles) OR u.is_admin)`
  )).rows;
  await sendTo(subs, {
    title: `🚨 CUISINE – Table ${ticket.table_number}${ticket.is_addition ? ' (ajout)' : ''}`,
    body: `Nouveau bon : ${ticket.dishes} plat${ticket.dishes > 1 ? 's' : ''} à préparer`,
    group: `bon-${ticketId}`,
    kind: 'kitchen',
    ticketId,
  }, ALERT_REPEATS);
});

// Plats prêts sur une commande → « toutes les tables », ou « mes tables » pour le serveur
// qui a envoyé un bon de cette commande
export const notifyDishesReady = (orderId: number) => inBackground(async () => {
  const info = (await pool.query(
    `SELECT tb.number AS table_number,
            (SELECT COALESCE(SUM(r.quantity), 0)::int FROM order_items r
              WHERE r.order_id = o.id AND r.kitchen_status = 'pret'
                AND (o.ready_seen_at IS NULL OR r.ready_at > o.ready_seen_at)) AS ready
     FROM orders o JOIN tables tb ON tb.id = o.table_id
     WHERE o.id = $1 AND o.status = 'en_cours'`,
    [orderId]
  )).rows[0];
  if (!info || info.ready === 0) return;
  const subs = (await pool.query(
    `SELECT s.id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s
     JOIN users u ON u.id = s.user_id
     WHERE u.approved AND ('serveur' = ANY(u.roles) OR u.is_admin)
       AND (s.notify_ready_all OR (s.notify_ready_mine AND s.user_id IN (
         SELECT created_by FROM kitchen_tickets WHERE order_id = $1 AND created_by IS NOT NULL
       )))`,
    [orderId]
  )).rows;
  await sendTo(subs, {
    title: `🍽️ PRÊT – Table ${info.table_number}`,
    body: `${info.ready} plat${info.ready > 1 ? 's' : ''} prêt${info.ready > 1 ? 's' : ''} à servir`,
    group: `pret-${orderId}`,
    kind: 'ready',
  }, ALERT_REPEATS);
});

// Notification d'essai vers un seul téléphone
export const notifyTest = async (subscriptionId: number) => {
  const sub = (await pool.query(
    'SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE id = $1',
    [subscriptionId]
  )).rows;
  await sendTo(sub, { title: '🔔 Carthage – Essai', body: 'Les notifications fonctionnent sur ce téléphone.', group: 'test', kind: 'test' });
};
