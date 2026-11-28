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
  status: 'en_attente' | 'en_cours' | 'terminé';
}

interface Payment {
  id: number;
  amount: number;
  time: string;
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
  const [paying, setPaying] = useState(false);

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
        status: item.status || 'en_attente',
      }))
    );
    setPayments(
      (data.payments ?? []).map((p: any) => ({
        id: p.id,
        amount: parseFloat(p.amount) || 0,
        time: new Date(p.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      }))
    );
    setTotal(parseFloat(data.total) || 0);
    setPaid(parseFloat(data.paid) || 0);
    setRemaining(parseFloat(data.remaining) || 0);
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
  const pay = async (amount: number) => {
    setPaying(true);
    try {
      const response = await apiFetch(`/api/orders/table/${tableId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        showAlert('Paiement refusé', data.error || 'Impossible de traiter le paiement');
        return;
      }
      setAmountText('');
      if (data.closed) {
        showAlert('Addition réglée', `Table ${tableNumber} libérée.`, [
          { text: 'OK', onPress: () => navigation.goBack() },
        ]);
      } else {
        applyOrder(data);
      }
    } catch {
      showAlert('Erreur', 'Impossible de contacter le serveur.');
    } finally {
      setPaying(false);
    }
  };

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
    showAlert('Encaisser', `Encaisser ${euros(amount)} ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Encaisser', onPress: () => pay(amount) },
    ]);
  };

  // Tout le reste d'un coup
  const handlePayRemaining = () => {
    showAlert('Encaisser le reste', `Encaisser ${euros(remaining)} et libérer la table ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Encaisser', onPress: () => pay(remaining) },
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
            orderItems.map(item => (
              <View key={item.id} style={[styles.orderItem, { borderLeftColor: getStatusColor(item.status) }]}>
                <View style={styles.itemInfo}>
                  <Text style={styles.itemName}>
                    {item.quantity}x {item.dishName}
                  </Text>
                  <Text style={styles.itemPrice}>{euros(item.price * item.quantity)}</Text>
                </View>
                <View style={styles.itemStatus}>
                  <Text style={styles.statusIcon}>{getStatusIcon(item.status)}</Text>
                  <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
                    {getStatusText(item.status)}
                  </Text>
                </View>
              </View>
            ))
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
                  Part {index + 1} · {p.time}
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
