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
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';

interface OrderItem {
  id: number;
  dishName: string;
  quantity: number;
  price: number;
  paidQuantity: number; // exemplaires déjà payés « par plat »
  status: 'en_attente' | 'en_cours' | 'terminé';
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
  const [amountText, setAmountText] = useState('');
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
        status: item.status || 'en_attente',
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
    fetchOrder();
    const unsubscribe = navigation.addListener?.('focus', fetchOrder);
    return unsubscribe;
  }, [fetchOrder, navigation]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'en_attente': return colors.danger;
      case 'en_cours': return colors.warning;
      case 'terminé': return colors.success;
      default: return colors.mutedLight;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'en_attente': return 'En attente';
      case 'en_cours': return 'En cours';
      case 'terminé': return 'Terminé';
      default: return 'Inconnu';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'en_attente': return '⏰';
      case 'en_cours': return '🍳';
      case 'terminé': return '✅';
      default: return '❓';
    }
  };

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
      setAmountText('');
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

  // Une personne paie le montant tapé
  const handlePartialPayment = () => {
    const amount = parseAmount(amountText);
    if (amount === null) {
      showAlert('Montant invalide', 'Tapez un montant, par exemple 15 ou 12,50.');
      return;
    }
    if (amount > remaining + 0.001) {
      showAlert('Montant trop élevé', `Le reste à payer est de ${euros(remaining)}.`);
      return;
    }
    const change = changeFor(amount);
    showAlert('Encaisser', `Encaisser ${euros(amount)} ?${changeText(change)}`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Encaisser', onPress: () => pay({ amount }, change) },
    ]);
  };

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
  const typedAmount = parseAmount(amountText);

  // Ce que le client règle maintenant : sa sélection de plats, sinon le montant tapé, sinon tout le reste
  const due = selectedLines.length > 0 ? selectedTotal : typedAmount ?? remaining;
  const dueLabel =
    selectedLines.length > 0 ? 'la sélection' : typedAmount !== null ? 'cette part' : 'le reste';
  const given = parseAmount(givenText);
  const changeNow = changeFor(due);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Table {tableNumber}</Text>
        <View style={styles.placeholder} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.sectionTitle}>Plats commandés ({orderItems.length})</Text>

          {loading ? (
            <ActivityIndicator style={{ marginVertical: 20 }} color={colors.primary} />
          ) : !hasOrder ? (
            <Text style={styles.empty}>Aucune commande en cours pour cette table</Text>
          ) : (
            orderItems.map(item => {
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
                    allPaid
                      ? `${item.dishName}, payé`
                      : `${item.dishName}, ${count} sélectionné sur ${unpaid} à payer`
                  }
                  style={[
                    styles.orderItem,
                    { borderLeftColor: allPaid ? colors.success : getStatusColor(item.status) },
                    count > 0 && styles.orderItemSelected,
                    allPaid && styles.orderItemPaid,
                  ]}
                >
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, allPaid && styles.itemNamePaid]}>
                      {item.quantity}x {item.dishName}
                    </Text>
                    <Text style={[styles.itemPrice, allPaid && styles.itemNamePaid]}>
                      {euros(item.price * item.quantity)}
                    </Text>
                  </View>
                  <View style={styles.itemStatus}>
                    {allPaid ? (
                      <Text style={styles.paidBadge}>✓ Payé</Text>
                    ) : (
                      <>
                        <Text style={styles.statusIcon}>{getStatusIcon(item.status)}</Text>
                        <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
                          {getStatusText(item.status)}
                        </Text>
                        {item.paidQuantity > 0 && (
                          <Text style={styles.partialBadge}>
                            {item.paidQuantity} payé{item.paidQuantity > 1 ? 's' : ''}
                          </Text>
                        )}
                        {count > 0 && (
                          <Text style={styles.selectedBadge}>
                            {count} sélectionné{count > 1 ? 's' : ''}
                          </Text>
                        )}
                      </>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })
          )}

          {hasOrder && remaining > 0 && (
            <Text style={styles.selectHint}>Touchez un plat pour l'encaisser à part.</Text>
          )}

          {selectedLines.length > 0 && (
            <TouchableOpacity
              style={[styles.button, styles.selectionButton, paying && styles.buttonDisabled]}
              onPress={handlePaySelection}
              disabled={paying}
            >
              <Text style={styles.payButtonText}>Encaisser la sélection ({euros(selectedTotal)})</Text>
            </TouchableOpacity>
          )}

          {/* Addition */}
          <View style={styles.billContainer}>
            <View style={styles.billRow}>
              <Text style={styles.billLabel}>Total</Text>
              <Text style={styles.billValue}>{euros(total)}</Text>
            </View>
            {payments.map((p, index) => (
              <View key={p.id} style={styles.billRow}>
                <Text style={styles.paymentLabel}>
                  {p.description ?? `Part ${index + 1}`} · {p.time}
                </Text>
                <Text style={styles.paymentValue}>− {euros(p.amount)}</Text>
              </View>
            ))}
            {paid > 0 && (
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Déjà payé</Text>
                <Text style={styles.billValue}>{euros(paid)}</Text>
              </View>
            )}
            <View style={[styles.billRow, styles.totalRow]}>
              <Text style={styles.totalLabel}>Reste à payer</Text>
              <Text style={styles.totalValue}>{euros(remaining)}</Text>
            </View>
          </View>

          <TouchableOpacity style={[styles.button, styles.addButton]} onPress={handleAddItems}>
            <Text style={styles.addButtonText}>➕ Ajouter des plats</Text>
          </TouchableOpacity>

          {hasOrder && remaining > 0 && (
            <View style={styles.payBox}>
              <Text style={styles.payTitle}>Encaisser une part</Text>
              <Text style={styles.payHint}>Tapez ce que la personne paie.</Text>
              <View style={styles.amountRow}>
                <TextInput
                  style={styles.amountInput}
                  value={amountText}
                  onChangeText={setAmountText}
                  placeholder="0,00"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Montant payé"
                  returnKeyType="done"
                  onSubmitEditing={handlePartialPayment}
                />
                <Text style={styles.amountCurrency}>€</Text>
              </View>
              {typedAmount !== null && typedAmount < remaining && (
                <Text style={styles.payHint}>Reste ensuite : {euros(remaining - typedAmount)}</Text>
              )}

              {/* Rendu de monnaie */}
              <View style={styles.changeBox}>
                <Text style={styles.changeTitle}>Le client donne (espèces)</Text>
                <View style={styles.billsRow}>
                  {[5, 10, 20, 50, 100].map(value => (
                    <TouchableOpacity
                      key={value}
                      style={[styles.billChip, given === value && styles.billChipActive]}
                      onPress={() => setGivenText(given === value ? '' : String(value))}
                      accessibilityLabel={`Le client donne ${value} euros`}
                    >
                      <Text style={[styles.billChipText, given === value && styles.billChipTextActive]}>
                        {value} €
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.amountRow}>
                  <TextInput
                    style={[styles.amountInput, styles.givenInput]}
                    value={givenText}
                    onChangeText={setGivenText}
                    placeholder="Autre montant"
                    placeholderTextColor={colors.placeholder}
                    keyboardType="decimal-pad"
                    accessibilityLabel="Montant donné par le client"
                    returnKeyType="done"
                  />
                  <Text style={styles.amountCurrency}>€</Text>
                </View>
                {given !== null && (
                  changeNow !== null ? (
                    <View style={styles.changeResult}>
                      <Text style={styles.changeResultLabel}>
                        À rendre ({dueLabel} : {euros(due)})
                      </Text>
                      <Text style={styles.changeResultValue}>{euros(changeNow)}</Text>
                    </View>
                  ) : (
                    <Text style={styles.changeMissing}>
                      Il manque {euros(due - given)} pour {dueLabel} ({euros(due)})
                    </Text>
                  )
                )}
              </View>
              <TouchableOpacity
                style={[styles.button, styles.partButton, (paying || typedAmount === null) && styles.buttonDisabled]}
                onPress={handlePartialPayment}
                disabled={paying || typedAmount === null}
              >
                <Text style={styles.payButtonText}>
                  {typedAmount !== null ? `Encaisser ${euros(typedAmount)}` : 'Encaisser ce montant'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.payButton, paying && styles.buttonDisabled]}
                onPress={handlePayRemaining}
                disabled={paying}
              >
                {paying ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={styles.payButtonText}>💳 Encaisser le reste ({euros(remaining)})</Text>
                )}
              </TouchableOpacity>
            </View>
          )}

          {hasOrder && remaining === 0 && (
            <TouchableOpacity style={[styles.button, styles.payButton]} onPress={handleCloseFree}>
              <Text style={styles.payButtonText}>Libérer la table</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.sand,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: colors.primary,
  },
  backButton: {
    color: 'white',
    fontSize: 16,
  },
  title: {
    fontFamily: fonts.title,
    fontSize: 22,
    color: 'white',
  },
  placeholder: {
    width: 50, // Pour équilibrer le header
  },
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 0,
  },
  sectionTitle: {
    fontFamily: fonts.title,
    fontSize: 22,
    color: colors.ink,
    marginBottom: 15,
  },
  empty: {
    textAlign: 'center',
    marginVertical: 20,
    color: colors.muted,
  },
  orderItem: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  itemInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    flex: 1,
  },
  itemPrice: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.ink,
  },
  itemStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  orderItemSelected: {
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  orderItemPaid: {
    opacity: 0.6,
  },
  itemNamePaid: {
    textDecorationLine: 'line-through',
  },
  paidBadge: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.success,
  },
  partialBadge: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.success,
    marginLeft: 10,
  },
  selectedBadge: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
    marginLeft: 10,
  },
  selectHint: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 2,
    marginBottom: 10,
  },
  selectionButton: {
    backgroundColor: colors.primary,
  },
  statusIcon: {
    fontSize: 16,
    marginRight: 5,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
  },
  billContainer: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 20,
    marginVertical: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  billRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  billLabel: {
    fontSize: 16,
    color: colors.muted,
  },
  billValue: {
    fontSize: 16,
    color: colors.ink,
    fontWeight: '600',
  },
  paymentLabel: {
    fontSize: 14,
    color: colors.muted,
    paddingLeft: 8,
  },
  paymentValue: {
    fontSize: 14,
    color: colors.success,
    fontWeight: '600',
  },
  totalRow: {
    borderTopWidth: 1,
    borderTopColor: colors.sandDark,
    marginTop: 10,
    paddingTop: 15,
  },
  totalLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.ink,
  },
  totalValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: colors.ink,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  addButton: {
    backgroundColor: colors.primary,
  },
  addButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  changeBox: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.sandDark,
  },
  changeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: 10,
  },
  billsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  billChip: {
    minWidth: 56,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.sandDark,
    backgroundColor: 'white',
    alignItems: 'center',
  },
  billChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  billChipText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  billChipTextActive: { color: 'white' },
  givenInput: { fontSize: 18, paddingVertical: 10 },
  changeResult: {
    marginTop: 8,
    backgroundColor: colors.successLight,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  changeResultLabel: { fontSize: 14, color: colors.success, fontWeight: '600' },
  changeResultValue: { fontSize: 32, fontWeight: '800', color: colors.success, marginTop: 2 },
  changeMissing: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '600',
    color: colors.danger,
    textAlign: 'center',
  },
  payBox: {
    backgroundColor: colors.ivory,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.sandDark,
    padding: 16,
    marginTop: 8,
  },
  payTitle: {
    fontFamily: fonts.title,
    fontSize: 20,
    color: colors.ink,
  },
  payHint: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 4,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
  amountInput: {
    minWidth: 0, // sur le web, un champ refuse sinon de rétrécir et pousse le « € » hors de l'écran
    flex: 1,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: colors.sandDark,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
  },
  amountCurrency: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    marginLeft: 10,
  },
  partButton: {
    backgroundColor: colors.ink,
    marginTop: 12,
  },
  payButton: {
    backgroundColor: colors.success,
  },
  payButtonText: {
    color: 'white',
    fontSize: 17,
    fontWeight: 'bold',
  },
});

export default OrderScreen;
