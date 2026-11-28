// Limite les tentatives de connexion ratées pour empêcher d'essayer
// des mots de passe en boucle. Gardé en mémoire : remis à zéro au redémarrage.

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_PER_ACCOUNT = 8;        // essais ratés sur un même compte depuis une même adresse
const MAX_PER_IP = 30;            // essais ratés depuis une même adresse, tous comptes confondus

type Entry = { count: number; resetAt: number };
const failures = new Map<string, Entry>();

const keysFor = (ip: string, username: string) => [
  `ip:${ip}`,
  `acc:${ip}:${username.trim().toLowerCase()}`,
];

const current = (key: string): number => {
  const entry = failures.get(key);
  if (!entry) return 0;
  if (Date.now() > entry.resetAt) {
    failures.delete(key);
    return 0;
  }
  return entry.count;
};

// Renvoie le nombre de minutes à attendre si l'adresse ou le compte est bloqué, sinon 0
export const blockedMinutes = (ip: string, username: string): number => {
  const [ipKey, accKey] = keysFor(ip, username);
  if (current(ipKey) >= MAX_PER_IP || current(accKey) >= MAX_PER_ACCOUNT) {
    const resetAt = Math.max(failures.get(ipKey)?.resetAt ?? 0, failures.get(accKey)?.resetAt ?? 0);
    return Math.max(1, Math.ceil((resetAt - Date.now()) / 60000));
  }
  return 0;
};

export const recordFailure = (ip: string, username: string) => {
  for (const key of keysFor(ip, username)) {
    const count = current(key);
    const resetAt = failures.get(key)?.resetAt ?? Date.now() + WINDOW_MS;
    failures.set(key, { count: count + 1, resetAt });
  }
};

export const clearFailures = (ip: string, username: string) => {
  failures.delete(keysFor(ip, username)[1]);
};

// Nettoyage régulier des entrées expirées
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of failures) {
    if (now > entry.resetAt) failures.delete(key);
  }
}, WINDOW_MS).unref();
