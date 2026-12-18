import { Request, Response, NextFunction } from 'express';

// Garde le serveur éveillé pendant les heures d'ouverture.
//
// Sur l'offre gratuite de Render, le serveur s'endort après 15 minutes sans requête,
// et son réveil prend jusqu'à une minute. De 10 h à 23 h (heure de Paris), si personne
// ne l'a appelé depuis 10 minutes, il s'appelle lui-même par son adresse publique.
// En dehors de ces heures, il s'endort normalement (économise les heures gratuites).
// Le réveil du matin est fait par GitHub (.github/workflows/reveil-serveur.yml).

const OPEN_HOUR = 10;          // début (inclus), heure de Paris
const CLOSE_HOUR = 23;         // fin (exclue), heure de Paris
const IDLE_LIMIT_MS = 10 * 60 * 1000;  // bien avant les 15 min de Render
const CHECK_EVERY_MS = 30 * 1000;

let lastRequestAt = Date.now();

// À placer avant les routes : note l'heure de chaque requête reçue
export const trackRequests = (_req: Request, _res: Response, next: NextFunction) => {
  lastRequestAt = Date.now();
  next();
};

// Heure (0 à 23) à Paris, heure d'été comprise
const parisHour = (date = new Date()): number => {
  const hour = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' })
    .formatToParts(date)
    .find(part => part.type === 'hour')?.value;
  return Number(hour) % 24;
};

export const isOpeningHours = (date = new Date()): boolean => {
  const hour = parisHour(date);
  return hour >= OPEN_HOUR && hour < CLOSE_HOUR;
};

export const startKeepAwake = () => {
  // Adresse publique fournie par Render ; absente en local, où rien n'est fait
  const publicUrl = process.env.RENDER_EXTERNAL_URL;
  if (!publicUrl) {
    console.log('[REVEIL] Pas sur Render (RENDER_EXTERNAL_URL absent) : maintien éveillé désactivé');
    return;
  }

  setInterval(async () => {
    if (!isOpeningHours() || Date.now() - lastRequestAt < IDLE_LIMIT_MS) return;
    try {
      // Passe par l'adresse publique : Render compte cette requête comme de l'activité
      const res = await fetch(`${publicUrl}/api/health`, { signal: AbortSignal.timeout(30_000) });
      console.log(`[REVEIL] Aucun appel depuis 10 min, auto-appel : ${res.status}`);
    } catch (error) {
      console.error('[REVEIL] Auto-appel échoué :', error);
    }
  }, CHECK_EVERY_MS).unref();

  console.log(`[REVEIL] Maintien éveillé de ${OPEN_HOUR} h à ${CLOSE_HOUR} h (heure de Paris)`);
};
