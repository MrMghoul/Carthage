import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { showAlert } from '../alert';
import { apiFetch } from '../api';
import { colors, fonts, radius, type } from '../theme';
import Icon from '../components/Icon';
import { Button, Card, Pill, PillTone, Screen, ScreenHeader, SectionLabel } from '../components/ui';

interface OrderItem {
  id: number;
  dishName: string;
  quantity: number;
  price: number;
  paidQuantity: number; // exemplaires déjà payés « par plat »
  status: 'a_faire' | 'en_preparation' | 'pret' | null; // statut en cuisine (null : hors cuisine)
  note: string | null;
}

interface Payment {
  id: number;
  amount: number;
  time: string;
  description: string | null; // ex. « 1x Couscous agneau » pour un paiement par plats
}

interface OrderScreenProps {
  navigation: any;
  route: any;
}

// Statut en cuisine d'un plat (les plats hors cuisine n'en ont pas)
const STATUS_TONE: Record<'a_faire' | 'en_preparation' | 'pret', PillTone> = {
  a_faire: 'neutral', en_preparation: 'warning', pret: 'success',
};
const STATUS_LABEL: Record<'a_faire' | 'en_preparation' | 'pret', string> = {
  a_faire: 'En attente cuisine', en_preparation: 'En préparation', pret: 'Prêt à servir',
};

const euros = (value: number) => `${value.toFixed(2).replace('.', ',')} €`;

// Lit un montant tapé au clavier ("12,50", "12.5", "12") ; null si invalide
const parseAmount = (text: string): number | null => {
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};

const OrderScreen: React.FC<OrderScreenProps> = ({ navigation, route }) => {
  const { tableId, tableNumber } = route.params;

  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const [paid, setPaid] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  // Montant donné par le client (espèces), pour calculer la monnaie à rendre
  const [givenText, setGivenText] = useState('');
  const [paying, setPaying] = useState(false);
  // Plats sélectionnés pour un paiement « par plat » : id de ligne → nombre d'exemplaires
  const [selected, setSelected] = useState<Record<number, number>>({});

  const applyOrder = (data: any) => {
    if (!data || !Array.isArray(data.items)) {
      setOrderItems([]);
      setPayments([]);
      setTotal(0);
      setPaid(0);
      setRemaining(0);
      return;
    }
    setOrderItems(
      data.items.map((item: any) => ({
        id: item.id,
        dishName: item.name,
        quantity: parseInt(item.quantity, 10) || 1,
        price: parseFloat(item.price) || 0,
        paidQuantity: parseInt(item.paid_quantity, 10) || 0,
        status: item.kitchen_status ?? null,
        note: item.note ?? null,
      }))
    );
    setPayments(
      (data.payments ?? []).map((p: any) => ({
        id: p.id,
        amount: parseFloat(p.amount) || 0,
        time: new Date(p.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        description: p.description ?? null,
      }))
    );
    setTotal(parseFloat(data.total) || 0);
    setPaid(parseFloat(data.paid) || 0);
    setRemaining(parseFloat(data.remaining) || 0);
    setSelected({});
  };

  const fetchOrder = useCallback(async () => {
    try {
      const response = await apiFetch(`/api/orders/table/${tableId}`);
      applyOrder(response.ok ? await response.json() : null);
    } catch {
      applyOrder(null);
    } finally {
      setLoading(false);
    }
  }, [tableId]);

  // Recharge la commande à l'ouverture et à chaque retour sur l'écran
  // (par exemple après avoir ajouté des produits depuis le menu)
  useEffect(() => {
    // Ouvrir la table efface le badge « plats prêts » sur la liste des tables
    const markSeen = () => { apiFetch(`/api/orders/table/${tableId}/seen`, { method: 'PUT' }).catch(() => {}); };
    fetchOrder();
    markSeen();
    const unsubscribe = navigation.addListener?.('focus', () => { fetchOrder(); markSeen(); });
    return unsubscribe;
  }, [fetchOrder, navigation, tableId]);

  const handleAddItems = () => {
    navigation.navigate('Menu', { tableId, tableNumber });
  };

  // Envoie un paiement au serveur
  // change : monnaie à rendre au client (null si aucun montant donné n'a été saisi)
  const pay = async (
    payment: { amount: number } | { items: { id: number; quantity: number }[] },
    change: number | null = null
  ) => {
    setPaying(true);
    try {
      const response = await apiFetch(`/api/orders/table/${tableId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payment),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showAlert('Paiement refusé', data.error || 'Impossible de traiter le paiement');
        return;
      }
      setGivenText('');
      const changeLine = change !== null && change > 0 ? `\n\nÀ rendre : ${euros(change)}` : '';
      if (data.closed) {
        showAlert('Addition réglée', `Table ${tableNumber} libérée.${changeLine}`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } else {
        applyOrder(data);
        if (changeLine) showAlert('Paiement encaissé', changeLine.trim());
      }
    } catch {
      showAlert('Erreur', 'Impossible de contacter le serveur.');
    } finally {
      setPaying(false);
    }
  };

  // Rendu de monnaie : ce que le client donne moins ce qu'il doit (null si rien saisi ou pas assez)
  const changeFor = (due: number): number | null => {
    const given = parseAmount(givenText);
    if (given === null || given + 0.001 < due) return null;
    return Math.round((given - due) * 100) / 100;
  };
  const changeText = (change: number | null) =>
    change !== null && change > 0 ? `\n\nÀ rendre : ${euros(change)}` : '';

  // Toucher un plat : sélectionne un exemplaire de plus (jusqu'aux exemplaires non payés),
  // puis revient à zéro
  const toggleItem = (item: OrderItem) => {
    const unpaid = item.quantity - item.paidQuantity;
    if (unpaid <= 0 || remaining <= 0) return;
    setSelected(prev => {
      const next = (prev[item.id] ?? 0) + 1;
      const copy = { ...prev };
      if (next > unpaid) delete copy[item.id];
      else copy[item.id] = next;
      return copy;
    });
  };

  const selectedLines = orderItems.filter(i => selected[i.id]);
  const selectedTotal = selectedLines.reduce((sum, i) => sum + i.price * selected[i.id], 0);

  const handlePaySelection = () => {
    const recap = selectedLines.map(i => `${selected[i.id]}x ${i.dishName}`).join('\n');
    const change = changeFor(selectedTotal);
    showAlert('Encaisser ces plats', `${recap}\n\nTotal : ${euros(selectedTotal)}${changeText(change)}`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Encaisser',
        onPress: () => pay({ items: selectedLines.map(i => ({ id: i.id, quantity: selected[i.id] })) }, change),
      },
    ]);
  };

  // Tout le reste d'un coup
  const handlePayRemaining = () => {
    const change = changeFor(remaining);
    showAlert('Encaisser le reste', `Encaisser ${euros(remaining)} et libérer la table ?${changeText(change)}`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Encaisser', onPress: () => pay({ amount: remaining }, change) },
    ]);
  };

  // Commande à 0 € (produits offerts) : rien à encaisser, on libère la table
  const handleCloseFree = async () => {
    try {
      const response = await apiFetch(`/api/orders/table/${tableId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'payé' }),
      });
      if (!response.ok) throw new Error();
      showAlert('Table libérée', `Table ${tableNumber} libérée.`, [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch {
      showAlert('Erreur', 'Impossible de libérer la table.');
    }
  };

  const hasOrder = orderItems.length > 0;
  // Ce que le client règle maintenant : sa sélection de plats, sinon tout le reste
  const due = selectedLines.length > 0 ? selectedTotal : remaining;
  const dueLabel = selectedLines.length > 0 ? 'la sélection' : 'le reste';
  const given = parseAmount(givenText);
  const changeNow = changeFor(due);

  return (
    <Screen>
      <ScreenHeader
        title={`Table ${tableNumber}`}
        subtitle={hasOrder ? `${orderItems.length} plat${orderItems.length > 1 ? 's' : ''} · total ${euros(total)}` : 'Aucune commande'}
        onBack={() => navigation.goBack()}
        right={
          <TouchableOpacity style={styles.addBtn} onPress={handleAddItems} accessibilityRole="button" accessibilityLabel="Ajouter des plats">
            <Icon name="plus" size={18} color="#FFFFFF" strokeWidth={2.4} />
            <Text style={styles.addBtnText}>Plats</Text>
          </TouchableOpacity>
        }
      />

      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionRow}>
            <SectionLabel>Plats commandés</SectionLabel>
            {hasOrder && remaining > 0 && <Text style={type.small}>Touchez pour payer à part</Text>}
          </View>

          {loading ? (
            <ActivityIndicator style={{ marginVertical: 20 }} color={colors.primary} />
          ) : !hasOrder ? (
            <Text style={styles.empty}>Aucune commande en cours pour cette table</Text>
          ) : (
            <Card style={styles.itemsCard}>
              {orderItems.map((item, index) => {
                const unpaid = item.quantity - item.paidQuantity;
                const allPaid = unpaid <= 0;
                const count = selected[item.id] ?? 0;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={allPaid ? 1 : 0.7}
                    onPress={() => toggleItem(item)}
                    disabled={allPaid}
                    accessibilityRole="button"
                    accessibilityLabel={
                      allPaid ? `${item.dishName}, payé` : `${item.dishName}, ${count} sélectionné sur ${unpaid} à payer`
                    }
                    style={[
                      styles.itemRow,
                      index > 0 && styles.itemRowBorder,
                      count > 0 && styles.itemRowSelected,
                      allPaid && styles.itemRowPaid,
                    ]}
                  >
                    <View style={styles.itemMain}>
                      <Text style={[styles.itemName, allPaid && styles.struck]}>
                        {item.quantity}× {item.dishName}
                      </Text>
                      {!!item.note && <Text style={styles.itemNote}>{item.note}</Text>}
                      {allPaid ? (
                        <Pill tone="success" icon="check" label="Payé" />
                      ) : (
                        <View style={styles.pillRow}>
                          {item.status && <Pill tone={STATUS_TONE[item.status]} label={STATUS_LABEL[item.status]} />}
                          {item.paidQuantity > 0 && <Pill tone="success" icon="check" label={`${item.paidQuantity} payé${item.paidQuantity > 1 ? 's' : ''}`} />}
                        </View>
                      )}
                    </View>
                    <View style={styles.itemSide}>
                      <Text style={[styles.itemPrice, allPaid && styles.struck]}>{euros(item.price * item.quantity)}</Text>
                      {count > 0 && <Text style={styles.selectedText}>{count} sélectionné{count > 1 ? 's' : ''}</Text>}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </Card>
          )}

          {/* Addition */}
          {hasOrder && (
            <Card style={styles.billCard}>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Total</Text>
                <Text style={styles.billLabel}>{euros(total)}</Text>
              </View>
              {payments.map((p, index) => (
                <View key={p.id} style={styles.billRow}>
                  <Text style={styles.paymentLabel} numberOfLines={1}>{p.description ?? `Part ${index + 1}`} · {p.time}</Text>
                  <Text style={styles.paymentLabel}>− {euros(p.amount)}</Text>
                </View>
              ))}
              {paid > 0 && payments.length > 1 && (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Déjà payé</Text>
                  <Text style={styles.billLabel}>{euros(paid)}</Text>
                </View>
              )}
              <View style={styles.billDivider} />
              <View style={styles.billRow}>
                <Text style={styles.remainingLabel}>Reste à payer</Text>
                <Text style={styles.remainingValue}>{euros(remaining)}</Text>
              </View>
            </Card>
          )}

          {/* Rendu de monnaie */}
          {hasOrder && remaining > 0 && (
            <Card style={styles.cashCard}>
              <Text style={styles.cashTitle}>Le client donne</Text>
              <View style={styles.billsRow}>
                {[5, 10, 20, 50, 100].map(value => (
                  <TouchableOpacity
                    key={value}
                    style={[styles.billChip, given === value && styles.billChipActive]}
                    onPress={() => setGivenText(given === value ? '' : String(value))}
                    accessibilityRole="button"
                    accessibilityState={{ selected: given === value }}
                    accessibilityLabel={`Le client donne ${value} euros`}
                  >
                    <Text style={[styles.billChipText, given === value && styles.billChipTextActive]}>{value} €</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TextInput
                style={styles.givenInput}
                value={givenText}
                onChangeText={setGivenText}
                placeholder="Autre montant (€)"
                placeholderTextColor={colors.placeholder}
                keyboardType="decimal-pad"
                accessibilityLabel="Montant donné par le client"
                returnKeyType="done"
              />
              {given !== null && (
                changeNow !== null ? (
                  <View style={styles.changeResult}>
                    <Text style={styles.changeLabel}>À rendre · {dueLabel} {euros(due)}</Text>
                    <Text style={styles.changeValue}>{euros(changeNow)}</Text>
                  </View>
                ) : (
                  <Text style={styles.changeMissing}>Il manque {euros(due - given)} pour {dueLabel} ({euros(due)})</Text>
                )
              )}
            </Card>
          )}
        </ScrollView>

        {/* Actions fixées en bas */}
        {hasOrder && (
          <View style={[styles.bottomBar, selectedLines.length > 0 && remaining > 0 && styles.bottomBarStacked]}>
            {remaining > 0 ? (
              <>
                {selectedLines.length > 0 && (
                  <Button
                    label={`Encaisser la sélection · ${euros(selectedTotal)}`}
                    variant="secondary"
                    onPress={handlePaySelection}
                    disabled={paying}
                  />
                )}
                <Button
                  label={selectedLines.length > 0 ? `Tout encaisser · ${euros(remaining)}` : `Encaisser ${euros(remaining)}`}
                  variant="success"
                  icon="check"
                  onPress={handlePayRemaining}
                  loading={paying}
                  height={selectedLines.length > 0 ? 48 : 52}
                  style={selectedLines.length > 0 ? undefined : { flex: 1 }}
                />
              </>
            ) : (
              <Button label="Libérer la table" variant="success" icon="check" onPress={handleCloseFree} height={52} style={{ flex: 1 }} />
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </Screen>
  );
};

const styles = StyleSheet.create({
  body: { flex: 1, backgroundColor: colors.sand },
  content: { padding: 16, paddingBottom: 24, gap: 12 },
  addBtn: {
    height: 44, borderRadius: radius.md, backgroundColor: colors.primary, paddingHorizontal: 14,
    flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  addBtnText: { fontFamily: fonts.semibold, fontSize: 14, color: '#FFFFFF' },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  empty: { textAlign: 'center', marginVertical: 20, color: colors.muted, fontFamily: fonts.body, fontSize: 15 },
  itemsCard: { overflow: 'hidden' },
  itemRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingRight: 14, paddingLeft: 14,
    borderLeftWidth: 4, borderLeftColor: 'transparent',
  },
  itemRowBorder: { borderTopWidth: 1, borderTopColor: colors.sandDeep },
  itemRowSelected: { backgroundColor: colors.primaryLight, borderLeftColor: colors.primary },
  itemRowPaid: { opacity: 0.55 },
  itemMain: { flex: 1, gap: 5 },
  itemName: { ...type.item },
  itemNote: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  struck: { textDecorationLine: 'line-through' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemSide: { alignItems: 'flex-end', gap: 4 },
  itemPrice: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  selectedText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.primary },
  billCard: { padding: 16, gap: 8 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 },
  billLabel: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  paymentLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.success, flexShrink: 1 },
  billDivider: { height: 1, backgroundColor: colors.sandDeep, marginVertical: 2 },
  remainingLabel: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  remainingValue: { fontFamily: fonts.bold, fontSize: 26, color: colors.ink },
  cashCard: { padding: 16, gap: 10 },
  cashTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.ink },
  billsRow: { flexDirection: 'row', gap: 8 },
  billChip: {
    flex: 1, height: 42, borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.sandDark,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
  },
  billChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  billChipText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.ink },
  billChipTextActive: { color: '#FFFFFF' },
  givenInput: {
    minWidth: 0, height: 48, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.sandDark,
    paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 16, color: colors.ink, backgroundColor: colors.sand,
  },
  changeResult: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: colors.successLight, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10,
  },
  changeLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.successText, flexShrink: 1 },
  changeValue: { fontFamily: fonts.bold, fontSize: 24, color: colors.successText },
  changeMissing: { fontFamily: fonts.semibold, fontSize: 13, color: colors.danger, textAlign: 'center' },
  bottomBar: {
    flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12,
    backgroundColor: colors.sand, borderTopWidth: 1, borderTopColor: colors.line,
  },
  // Sélection en cours : deux boutons empilés, sur toute la largeur, pour que les montants restent lisibles
  bottomBarStacked: { flexDirection: 'column', gap: 8 },
});

export default OrderScreen;
