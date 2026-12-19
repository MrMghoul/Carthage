import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { apiFetch } from '../api';
import { showAlert } from '../alert';
import { colors, fonts } from '../theme';

type Status = 'a_faire' | 'en_preparation' | 'pret';

interface TicketItem {
  id: number;
  name: string;
  quantity: number;
  note: string | null;
  status: Status;
}

interface Ticket {
  id: number;
  table_number: string;
  is_addition: boolean;
  created_at: string;
  done_at: string | null;
  age_seconds: number; // ancienneté du bon au moment du chargement
  items: TicketItem[];
}

interface KitchenScreenProps {
  navigation: any;
}

const REFRESH_MS = 7000;   // nouveaux bons vérifiés toutes les 7 secondes
const WARN_MIN = 15;       // minuteur orange
const LATE_MIN = 25;       // minuteur rouge

const NEXT: Record<Status, Status> = { a_faire: 'en_preparation', en_preparation: 'pret', pret: 'a_faire' };
const STATUS_LABEL: Record<Status, string> = { a_faire: 'À faire', en_preparation: 'En préparation', pret: 'Prêt' };
const STATUS_ICON: Record<Status, string> = { a_faire: '⏳', en_preparation: '🍳', pret: '✅' };

// ── Sonnerie « nouveau bon » (version web : l'iPhone exige un appui pour autoriser le son) ──
// Un motif de 3 notes aigües répété 4 fois : environ 4,5 secondes, puis silence.
let audioContext: any = null;
const RING_NOTES = [1046, 1318, 1568];   // do – mi – sol, aigus pour couvrir le bruit de cuisine
const RING_REPEATS = 4;
const RING_PERIOD = 1.1;                  // secondes entre deux motifs

const playRing = () => {
  if (!audioContext) return;
  // Un compresseur permet de jouer plus fort sans saturer le haut-parleur
  const out = audioContext.createDynamicsCompressor();
  out.threshold.value = -12;
  out.ratio.value = 12;
  out.connect(audioContext.destination);
  const start = audioContext.currentTime + 0.05;
  for (let r = 0; r < RING_REPEATS; r++) {
    RING_NOTES.forEach((freq, i) => {
      const t = start + r * RING_PERIOD + i * 0.14;
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = 'square';                // timbre plus perçant qu'une note pure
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

// ── Écran toujours allumé pendant que l'écran Cuisine est affiché ──
const wakeLockSupported = Platform.OS === 'web' && typeof navigator !== 'undefined' && 'wakeLock' in navigator;
const canPlaySound = Platform.OS === 'web' && typeof window !== 'undefined' &&
  !!((window as any).AudioContext || (window as any).webkitAudioContext);

const KitchenScreen: React.FC<KitchenScreenProps> = () => {
  const [active, setActive] = useState<Ticket[]>([]);
  const [recent, setRecent] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [screenAwake, setScreenAwake] = useState(false);
  const [, setTick] = useState(0); // fait avancer les minuteurs

  const fetchedAt = useRef(Date.now());    // moment du dernier chargement
  const knownIds = useRef<Set<number> | null>(null);
  const soundRef = useRef(false);
  soundRef.current = soundOn;

  const fetchTickets = useCallback(async () => {
    // Inutile de recharger quand l'app est en arrière-plan
    if (Platform.OS === 'web' && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
      const res = await apiFetch('/api/kitchen/tickets');
      if (!res.ok) throw new Error();
      const data = await res.json();
      fetchedAt.current = Date.now();

      // Nouveau bon arrivé depuis le dernier chargement → ding
      const ids = new Set<number>(data.active.map((t: Ticket) => t.id));
      if (knownIds.current && soundRef.current) {
        for (const id of ids) {
          if (!knownIds.current.has(id)) { playRing(); break; }
        }
      }
      knownIds.current = new Set([...(knownIds.current ?? []), ...ids]);

      setActive(data.active);
      setRecent(data.recent);
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
    const refresh = setInterval(fetchTickets, REFRESH_MS);
    const timers = setInterval(() => setTick(t => t + 1), 30000);
    return () => { clearInterval(refresh); clearInterval(timers); };
  }, [fetchTickets]);

  // Empêche la mise en veille tant que l'écran Cuisine est affiché (le verrou saute quand l'app
  // passe en arrière-plan : on le redemande au retour)
  useEffect(() => {
    if (!wakeLockSupported) return;
    let lock: any = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || lock) return;
      try {
        lock = await (navigator as any).wakeLock.request('screen');
        if (cancelled) { lock.release(); return; }
        setScreenAwake(true);
        lock.addEventListener?.('release', () => { lock = null; setScreenAwake(false); });
      } catch {
        setScreenAwake(false);
      }
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release?.();
    };
  }, []);

  const enableSound = () => {
    if (!canPlaySound) return;
    if (soundOn) { setSoundOn(false); return; }
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    audioContext = audioContext ?? new Ctx();
    audioContext.resume?.();
    playRing(); // l'appui débloque le son sur iPhone, et permet de vérifier le volume
    setSoundOn(true);
  };

  // Ancienneté donnée par le serveur + temps écoulé depuis le chargement
  const minutesSince = (ticket: Ticket) =>
    Math.max(0, Math.floor((ticket.age_seconds + (Date.now() - fetchedAt.current) / 1000) / 60));

  // Toucher un plat : À faire → En préparation → Prêt → À faire
  const cycleItem = async (ticket: Ticket, item: TicketItem) => {
    const status = NEXT[item.status];
    setActive(prev => prev.map(t => t.id !== ticket.id ? t : {
      ...t, items: t.items.map(i => (i.id === item.id ? { ...i, status } : i)),
    }));
    try {
      const res = await apiFetch(`/api/kitchen/items/${item.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error();
    } catch {
      showAlert('Erreur', 'Le statut n’a pas pu être enregistré.');
    }
    fetchTickets();
  };

  const ticketAction = async (ticket: Ticket, action: 'ready' | 'reopen') => {
    try {
      const res = await apiFetch(`/api/kitchen/tickets/${ticket.id}/${action}`, { method: 'PUT' });
      if (!res.ok) throw new Error();
    } catch {
      showAlert('Erreur', 'Impossible de mettre à jour le bon.');
    }
    fetchTickets();
  };

  const renderTicket = (ticket: Ticket) => {
    const minutes = minutesSince(ticket);
    const timerColor = minutes >= LATE_MIN ? colors.danger : minutes >= WARN_MIN ? colors.warning : colors.muted;
    return (
      <View key={ticket.id} style={[styles.ticket, { borderLeftColor: minutes >= WARN_MIN ? timerColor : colors.primary }]}>
        <View style={styles.ticketHeader}>
          <View style={styles.ticketTitleRow}>
            <Text style={styles.ticketTable}>TABLE {ticket.table_number}</Text>
            {ticket.is_addition && <Text style={styles.additionBadge}>AJOUT</Text>}
          </View>
          <Text style={[styles.timer, { color: timerColor }]}>
            {minutes === 0 ? 'à l’instant' : `il y a ${minutes} min`}
          </Text>
        </View>

        {ticket.items.map(item => (
          <TouchableOpacity
            key={item.id}
            style={[styles.itemRow, item.status === 'pret' && styles.itemRowReady]}
            onPress={() => cycleItem(ticket, item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.quantity} ${item.name}, ${STATUS_LABEL[item.status]}. Toucher pour passer à ${STATUS_LABEL[NEXT[item.status]]}`}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, item.status === 'pret' && styles.itemNameReady]}>
                {item.quantity}x {item.name}
              </Text>
              {!!item.note && <Text style={styles.itemNote}>📝 {item.note}</Text>}
            </View>
            <View style={[styles.statusPill, styles[`pill_${item.status}`]]}>
              <Text style={[styles.statusText, styles[`pillText_${item.status}`]]}>
                {STATUS_ICON[item.status]} {STATUS_LABEL[item.status]}
              </Text>
            </View>
          </TouchableOpacity>
        ))}

        <TouchableOpacity style={styles.readyBtn} onPress={() => ticketAction(ticket, 'ready')}>
          <Text style={styles.readyBtnText}>✅ Tout prêt</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.sectionTitle}>Bons en cours ({active.length})</Text>
        {canPlaySound && (
          <TouchableOpacity
            style={[styles.soundBtn, soundOn && styles.soundBtnOn]}
            onPress={enableSound}
            accessibilityLabel={soundOn ? 'Couper la sonnerie' : 'Activer la sonnerie'}
          >
            <Text style={[styles.soundText, soundOn && styles.soundTextOn]}>
              {soundOn ? '🔔 Sonnerie active' : '🔕 Activer la sonnerie'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
      {screenAwake && <Text style={styles.awake}>☀️ Écran toujours allumé — laissez le téléphone branché</Text>}

      {offline && <Text style={styles.offline}>Connexion au serveur… nouvel essai dans quelques secondes</Text>}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {active.length === 0 && (
            <Text style={styles.empty}>Aucune commande en attente 👌</Text>
          )}
          {active.map(renderTicket)}

          {recent.length > 0 && (
            <View style={styles.recentBox}>
              <TouchableOpacity onPress={() => setShowRecent(v => !v)}>
                <Text style={styles.recentTitle}>
                  {showRecent ? '▼' : '▶'} Prêts récemment ({recent.length})
                </Text>
              </TouchableOpacity>
              {showRecent && recent.map(ticket => (
                <View key={ticket.id} style={styles.recentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentTable}>
                      Table {ticket.table_number}{ticket.is_addition ? ' (ajout)' : ''}
                    </Text>
                    <Text style={styles.recentItems} numberOfLines={1}>
                      {ticket.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.undoBtn}
                    onPress={() => ticketAction(ticket, 'reopen')}
                    accessibilityLabel={`Remettre en préparation la table ${ticket.table_number}`}
                  >
                    <Text style={styles.undoText}>Annuler</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles: any = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    gap: 8,
  },
  sectionTitle: { fontFamily: fonts.title, fontSize: 22, color: colors.ink, flexShrink: 1 },
  soundBtn: {
    flexShrink: 0,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  soundBtnOn: { backgroundColor: colors.primary },
  awake: { fontSize: 12, color: colors.muted, paddingHorizontal: 16, marginBottom: 4 },
  soundText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  soundTextOn: { color: 'white' },
  offline: {
    marginHorizontal: 16,
    padding: 8,
    borderRadius: 8,
    backgroundColor: colors.dangerLight,
    color: colors.danger,
    fontSize: 13,
    textAlign: 'center',
  },
  list: { padding: 16, paddingBottom: 40 },
  empty: { textAlign: 'center', color: colors.muted, fontSize: 16, marginTop: 40 },
  ticket: {
    backgroundColor: 'white',
    borderRadius: 14,
    borderLeftWidth: 6,
    padding: 14,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  ticketHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  ticketTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ticketTable: { fontSize: 18, fontWeight: '800', color: colors.ink, letterSpacing: 0.5 },
  additionBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: 'white',
    backgroundColor: colors.warning,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  timer: { fontSize: 14, fontWeight: '700' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.sandDeep,
  },
  itemRowReady: { opacity: 0.6 },
  itemName: { fontSize: 17, fontWeight: '700', color: colors.ink },
  itemNameReady: { textDecorationLine: 'line-through' },
  itemNote: { fontSize: 14, color: colors.danger, fontWeight: '600', marginTop: 3 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16 },
  statusText: { fontSize: 13, fontWeight: '700' },
  pill_a_faire: { backgroundColor: colors.sandDeep },
  pillText_a_faire: { color: colors.muted },
  pill_en_preparation: { backgroundColor: colors.primaryLight },
  pillText_en_preparation: { color: colors.primary },
  pill_pret: { backgroundColor: colors.successLight },
  pillText_pret: { color: colors.success },
  readyBtn: {
    marginTop: 10,
    backgroundColor: colors.success,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  readyBtnText: { color: 'white', fontSize: 17, fontWeight: '800' },
  recentBox: { marginTop: 10 },
  recentTitle: { fontSize: 16, fontWeight: '700', color: colors.muted, paddingVertical: 10 },
  recentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ivory,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.sandDark,
    padding: 12,
    marginBottom: 8,
  },
  recentTable: { fontSize: 15, fontWeight: '700', color: colors.ink },
  recentItems: { fontSize: 13, color: colors.muted, marginTop: 2 },
  undoBtn: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8, backgroundColor: colors.sandDeep },
  undoText: { fontSize: 14, fontWeight: '700', color: colors.ink },
});

export default KitchenScreen;
