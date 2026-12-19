import { Platform } from 'react-native';

// Sonnerie « nouveau bon » partagée par toute l'app (version web).
// Elle reste activée quand on change d'onglet, tant que l'app est ouverte.
// L'iPhone exige un appui pour autoriser le son : bouton « Activer la sonnerie » de l'écran Cuisine.

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const AudioCtx: any = isWeb ? ((window as any).AudioContext || (window as any).webkitAudioContext) : null;

export const ringSupported = !!AudioCtx;

let audioContext: any = null;
let enabled = false;
const listeners = new Set<(on: boolean) => void>();

// Bons déjà connus pendant cette ouverture de l'app (pour ne sonner qu'une fois par bon)
const knownTickets = new Set<number>();
let initialized = false;

// Un motif de 3 notes aigües répété 4 fois : environ 4,5 secondes, puis silence
const RING_NOTES = [1046, 1318, 1568];
const RING_REPEATS = 4;
const RING_PERIOD = 1.1;

const schedule = () => {
  const out = audioContext.createDynamicsCompressor(); // plus fort sans saturer
  out.threshold.value = -12;
  out.ratio.value = 12;
  out.connect(audioContext.destination);
  const start = audioContext.currentTime + 0.05;
  for (let r = 0; r < RING_REPEATS; r++) {
    RING_NOTES.forEach((freq, i) => {
      const t = start + r * RING_PERIOD + i * 0.14;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.9, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain).connect(out);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }
};

export const playRing = async () => {
  if (!audioContext) return;
  // L'iPhone met le son en pause (appel, autre app, veille) : on le relance avant de jouer
  if (audioContext.state !== 'running') {
    try { await audioContext.resume(); } catch { /* bloqué : sera relancé au prochain appui */ }
  }
  schedule();
};

export const isRingEnabled = () => enabled;

export const onRingChange = (listener: (on: boolean) => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

// À appeler depuis un appui (exigence de l'iPhone)
export const setRingEnabled = (on: boolean) => {
  if (!ringSupported) return;
  if (on) {
    audioContext = audioContext ?? new AudioCtx();
    audioContext.resume?.();
    playRing(); // permet aussi de vérifier le volume
  }
  enabled = on;
  listeners.forEach(l => l(on));
};

// Si l'iPhone a mis le son en pause, n'importe quel appui sur l'écran le réactive
if (isWeb) {
  const unlock = () => {
    if (enabled && audioContext && audioContext.state !== 'running') audioContext.resume?.();
  };
  window.addEventListener('touchend', unlock, { passive: true });
  window.addEventListener('click', unlock, { passive: true });
}

// Signale des bons reçus (liste de l'écran Cuisine ou notification). Sonne s'il y en a un nouveau.
// Le tout premier chargement de l'app ne sonne pas pour les bons déjà en attente.
export const noteTickets = (ids: number[]) => {
  const isNew = ids.some(id => !knownTickets.has(id));
  ids.forEach(id => knownTickets.add(id));
  if (!initialized) { initialized = true; return; }
  if (isNew && enabled) playRing();
};

// Une notification « nouveau bon » arrive pendant que l'app est ouverte : sonne tout de suite,
// même si on n'est pas sur l'écran Cuisine
export const listenForKitchenPush = () => {
  if (!isWeb || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.addEventListener('message', event => {
    const data = event.data;
    if (data?.type === 'carthage-push' && data.kind === 'kitchen' && typeof data.ticketId === 'number') {
      initialized = true;
      noteTickets([data.ticketId]);
    }
  });
};
