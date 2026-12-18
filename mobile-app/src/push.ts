import { Platform } from 'react-native';
import { apiFetch } from './api';

// Notifications sur le téléphone (version web de l'app uniquement)

export interface PushPrefs {
  notify_kitchen: boolean;
  notify_ready_mine: boolean;
  notify_ready_all: boolean;
}

export const NO_PREFS: PushPrefs = { notify_kitchen: false, notify_ready_mine: false, notify_ready_all: false };

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

export const pushSupported = (): boolean =>
  isWeb && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// iPhone/iPad dans Safari, pas depuis l'icône de l'écran d'accueil : les notifications n'y sont pas possibles
export const isIosOutsideApp = (): boolean => {
  if (!isWeb) return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = (window.navigator as any).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches;
  return ios && !standalone;
};

export const permissionState = (): NotificationPermission | 'unsupported' =>
  pushSupported() ? Notification.permission : 'unsupported';

// Enregistre le service worker au démarrage (nécessaire pour recevoir les notifications)
export const registerServiceWorker = () => {
  if (!isWeb || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(error => console.warn('[PUSH] service worker :', error));
};

const keyToBytes = (base64: string) => {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

export const getPublicKey = async (): Promise<string | null> => {
  try {
    const res = await apiFetch('/api/push/public-key');
    if (!res.ok) return null;
    return (await res.json()).publicKey ?? null;
  } catch {
    return null;
  }
};

const currentSubscription = async (): Promise<PushSubscription | null> => {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
};

// Choix enregistrés pour ce téléphone (tout décoché s'il n'est pas abonné)
export const loadPrefs = async (): Promise<PushPrefs> => {
  const sub = await currentSubscription();
  if (!sub) return NO_PREFS;
  const res = await apiFetch('/api/push/subscription/status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  const data = res.ok ? await res.json() : null;
  return data ?? NO_PREFS;
};

// Enregistre les choix. Doit être appelé depuis un appui (l'iPhone l'exige pour demander l'autorisation).
// Tout décoché : le téléphone est désabonné.
export const savePrefs = async (prefs: PushPrefs, publicKey: string): Promise<PushPrefs> => {
  const wantsAny = prefs.notify_kitchen || prefs.notify_ready_mine || prefs.notify_ready_all;
  let sub = await currentSubscription();

  if (!wantsAny) {
    if (sub) {
      await apiFetch('/api/push/subscription/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    return NO_PREFS;
  }

  if (Notification.permission !== 'granted') {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('permission');
  }
  if (!sub) {
    const reg = await navigator.serviceWorker.ready;
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  }
  const res = await apiFetch('/api/push/subscription', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON(), ...prefs }),
  });
  if (!res.ok) throw new Error('server');
  return res.json();
};

// Notification d'essai vers ce téléphone
export const sendTest = async (): Promise<boolean> => {
  const sub = await currentSubscription();
  if (!sub) return false;
  const res = await apiFetch('/api/push/test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  });
  return res.ok;
};

// À la déconnexion : ce téléphone ne reçoit plus les notifications du compte
export const unsubscribeThisPhone = async () => {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await apiFetch('/api/push/subscription/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    await sub.unsubscribe();
  } catch {
    // pas grave : le serveur nettoie les abonnements qui ne répondent plus
  }
};
