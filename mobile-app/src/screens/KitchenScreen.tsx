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
import { colors, fonts, radius, type } from '../theme';
import Icon from '../components/Icon';
import { Button, Card, Pill, PillTone } from '../components/ui';
import { ringSupported, isRingEnabled, setRingEnabled, onRingChange, noteTickets } from '../kitchenAlert';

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
const STATUS_TONE: Record<Status, PillTone> = { a_faire: 'neutral', en_preparation: 'warning', pret: 'success' };

// ── Écran toujours allumé pendant que l'écran Cuisine est affiché ──
const wakeLockSupported = Platform.OS === 'web' && typeof navigator !== 'undefined' && 'wakeLock' in navigator;

const KitchenScreen: React.FC<KitchenScreenProps> = () => {
  const [active, setActive] = useState<Ticket[]>([]);
  const [recent, setRecent] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [showRecent, setShowRecent] = useState(false);
  // La sonnerie est réglée pour toute l'app : elle reste active quand on change d'onglet
  const [soundOn, setSoundOn] = useState(isRingEnabled());
  useEffect(() => onRingChange(setSoundOn), []);
  const [screenAwake, setScreenAwake] = useState(false);
  const [, setTick] = useState(0); // fait avancer les minuteurs

  const fetchedAt = useRef(Date.now());    // moment du dernier chargement

  const fetchTickets = useCallback(async () => {
    // Inutile de recharger quand l'app est en arrière-plan
    if (Platform.OS === 'web' && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    try {
      const res = await apiFetch('/api/kitchen/tickets');
      if (!res.ok) throw new Error();
      const data = await res.json();
      fetchedAt.current = Date.now();

      // Nouveau bon arrivé → sonnerie (une seule fois par bon, si elle est activée)
      noteTickets(data.active.map((t: Ticket) => t.id));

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

  const enableSound = () => setRingEnabled(!soundOn);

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
    const late = minutes >= LATE_MIN;
    const warn = minutes >= WARN_MIN;
    const timerColor = late ? colors.danger : warn ? colors.warningText : colors.muted;
    return (
      <Card key={ticket.id} style={[styles.ticket, late && styles.ticketLate, !late && warn && styles.ticketWarn]}>
        <View style={[styles.ticketHeader, late && { backgroundColor: colors.dangerLight }, !late && warn && { backgroundColor: colors.warningLight }]}>
          <View style={styles.ticketTitleRow}>
            <Text style={styles.ticketTable} numberOfLines={1}>Table {ticket.table_number}</Text>
            {ticket.is_addition && <Pill tone="addition" label="AJOUT" />}
          </View>
          <View style={styles.timerRow}>
            <Icon name="clock" size={15} color={timerColor} strokeWidth={2.2} />
            <Text style={[styles.timer, { color: timerColor }]}>{minutes === 0 ? 'à l’instant' : `${minutes} min`}</Text>
          </View>
        </View>

        {ticket.items.map((item, index) => (
          <TouchableOpacity
            key={item.id}
            style={[styles.itemRow, index > 0 && styles.itemRowBorder, item.status === 'pret' && styles.itemRowReady]}
            onPress={() => cycleItem(ticket, item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.quantity} ${item.name}, ${STATUS_LABEL[item.status]}. Toucher pour passer à ${STATUS_LABEL[NEXT[item.status]]}`}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.itemName, item.status === 'pret' && styles.struck]}>{item.quantity}× {item.name}</Text>
              {!!item.note && <Text style={styles.itemNote}>{item.note}</Text>}
            </View>
            <Pill tone={STATUS_TONE[item.status]} label={STATUS_LABEL[item.status]} />
          </TouchableOpacity>
        ))}

        <View style={styles.ticketFooter}>
          <Button label="Tout prêt" variant="success" icon="check" onPress={() => ticketAction(ticket, 'ready')} />
        </View>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.sectionTitle} numberOfLines={1}>
          Bons en cours <Text style={styles.count}>{active.length}</Text>
        </Text>
        {ringSupported && (
          <TouchableOpacity
            style={[styles.soundBtn, soundOn && styles.soundBtnOn]}
            onPress={enableSound}
            accessibilityRole="switch"
            accessibilityState={{ checked: soundOn }}
            accessibilityLabel={soundOn ? 'Couper la sonnerie' : 'Activer la sonnerie'}
          >
            <Icon name={soundOn ? 'bell' : 'bellOff'} size={16} color={soundOn ? colors.primary : colors.muted} />
            <Text style={[styles.soundText, soundOn && styles.soundTextOn]}>{soundOn ? 'Sonnerie ✓' : 'Sonnerie'}</Text>
          </TouchableOpacity>
        )}
      </View>
      {screenAwake && <Text style={styles.awake}>Écran toujours allumé · laissez le téléphone branché</Text>}
      {offline && <Text style={styles.offline}>Connexion au serveur… nouvel essai dans quelques secondes</Text>}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {active.length === 0 && (
            <View style={styles.emptyBox}>
              <Icon name="chef" size={36} color={colors.mutedLight} />
              <Text style={styles.empty}>Aucune commande en attente</Text>
            </View>
          )}
          {active.map(renderTicket)}

          {recent.length > 0 && (
            <View style={styles.recentBox}>
              <TouchableOpacity style={styles.recentToggle} onPress={() => setShowRecent(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: showRecent }}>
                <View style={{ transform: [{ rotate: showRecent ? '90deg' : '0deg' }] }}>
                  <Icon name="chevron" size={16} color={colors.muted} />
                </View>
                <Text style={styles.recentTitle}>Prêts récemment ({recent.length})</Text>
              </TouchableOpacity>
              {showRecent && recent.map(ticket => (
                <Card key={ticket.id} style={styles.recentRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.recentTable}>Table {ticket.table_number}{ticket.is_addition ? ' (ajout)' : ''}</Text>
                    <Text style={styles.recentItems} numberOfLines={1}>
                      {ticket.items.map(i => `${i.quantity}× ${i.name}`).join(', ')}
                    </Text>
                  </View>
                  <Button
                    label="Annuler"
                    variant="ghost"
                    height={40}
                    onPress={() => ticketAction(ticket, 'reopen')}
                    accessibilityLabel={`Remettre en préparation la table ${ticket.table_number}`}
                  />
                </Card>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingTop: 18, paddingBottom: 6, gap: 10,
  },
  sectionTitle: { ...type.title, flexShrink: 1 },
  count: { fontFamily: fonts.semibold, fontSize: 16, color: colors.muted },
  soundBtn: {
    flexShrink: 0, height: 36, borderRadius: radius.pill, paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.sandDeep,
  },
  soundBtnOn: { backgroundColor: colors.primaryLight },
  soundText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  soundTextOn: { color: colors.primary },
  awake: { ...type.small, fontSize: 12, paddingHorizontal: 16, marginBottom: 4 },
  offline: {
    marginHorizontal: 16, marginBottom: 6, padding: 8, borderRadius: radius.sm, overflow: 'hidden',
    backgroundColor: colors.dangerLight, color: colors.danger, fontFamily: fonts.medium, fontSize: 13, textAlign: 'center',
  },
  list: { padding: 16, paddingTop: 8, paddingBottom: 40, gap: 12 },
  emptyBox: { alignItems: 'center', gap: 10, marginTop: 50 },
  empty: { color: colors.muted, fontFamily: fonts.medium, fontSize: 16 },
  ticket: { overflow: 'hidden' },
  ticketLate: { borderColor: colors.danger, borderWidth: 1.5 },
  ticketWarn: { borderColor: colors.warning, borderWidth: 1.5 },
  ticketHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 12, gap: 8,
  },
  ticketTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  ticketTable: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  timerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  timer: { fontFamily: fonts.bold, fontSize: 13 },
  itemRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.sandDeep,
  },
  itemRowBorder: {},
  itemRowReady: { opacity: 0.6 },
  itemName: { ...type.item },
  struck: { textDecorationLine: 'line-through' },
  itemNote: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger },
  ticketFooter: { paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 },
  recentBox: { marginTop: 4, gap: 8 },
  recentToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44 },
  recentTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.muted },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 14, paddingRight: 4 },
  recentTable: { fontFamily: fonts.semibold, fontSize: 15, color: colors.ink },
  recentItems: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, marginTop: 2 },
});

export default KitchenScreen;
