import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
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

interface OrderScreenProps {
  navigation: any;
  route: any;
}

const OrderScreen: React.FC<OrderScreenProps> = ({ navigation, route }) => {
  const { tableId, tableNumber } = route.params;
  
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);

  const fetchOrderItems = useCallback(async () => {
      try {
        const url = `/api/orders/table/${tableId}`;
        console.log("🚀 Appel API:", url);
        
        console.log("⏳ Avant fetch...");
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        const response = await apiFetch(url, { signal: controller.signal });
        clearTimeout(timeout);
        console.log("✅ Fetch reçu!");
        console.log("📊 Statut réponse:", response.status, response.ok);
        
        console.log("⏳ Avant JSON parse...");
        const data = await response.json();
        console.log("✅ JSON parsé!");
        console.log("📦 Données reçues:", JSON.stringify(data, null, 2));
        
        if (!response.ok) {
          console.warn(`❌ Erreur ${response.status}: Aucune commande pour la table ${tableId}`);
          setOrderItems([]);
          return;
        }

        if (!data.items || data.items.length === 0) {
          console.warn("⚠️ Pas de items dans la réponse");
          setOrderItems([]);
          return;
        }

        const formattedItems = data.items.map((item: any) => ({
          id: item.id,
          dishName: item.name,
          quantity: parseInt(item.quantity) || 1,
          price: parseFloat(item.price) || 0,
          status: item.status || 'en_attente',
        }));
        console.log("✅ Items formatés:", formattedItems);
        setOrderItems(formattedItems);
      } catch (error) {
        console.error('❌ Erreur catch:', error);
        console.error('❌ Type d\'erreur:', error instanceof Error ? error.message : String(error));
        setOrderItems([]);
      }
  }, [tableId]);

  // Recharge la commande à l'ouverture et à chaque retour sur l'écran
  // (par exemple après avoir ajouté des produits depuis le menu)
  useEffect(() => {
    fetchOrderItems();
    const unsubscribe = navigation.addListener?.('focus', fetchOrderItems);
    return unsubscribe;
  }, [fetchOrderItems, navigation]);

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

  const getTotal = () => {
    return orderItems.reduce((total, item) => total + (item.price * item.quantity), 0);
  };

  const handleAddItems = () => {
    navigation.navigate('Menu', { tableId, tableNumber });
  };

  const handlePayment = () => {
    showAlert(
      'Confirmer le paiement',
      `Montant total : ${getTotal().toFixed(2)} €`,
      [
        { text: 'Annuler', style: 'cancel' },
        { 
          text: 'Confirmer', 
          onPress: () => completePayment()
        }
      ]
    );
  };

  const completePayment = async () => {
    try {
      // Mettre à jour le statut de la commande à "payé"
      const response = await apiFetch(`/api/orders/table/${tableId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'payé' })
      });

      if (response.ok) {
        // Réinitialiser la table
        setOrderItems([]);
        showAlert('Paiement confirmé', 'La table a été libérée', [
          { text: 'OK', onPress: () => navigation.goBack() }
        ]);
      }
    } catch {
      showAlert('Erreur', 'Impossible de traiter le paiement');
    }
  };

  const renderOrderItem = ({ item }: { item: OrderItem }) => (
    <View style={[styles.orderItem, { borderLeftColor: getStatusColor(item.status) }]}>
      <View style={styles.itemInfo}>
        <Text style={styles.itemName}>
          {item.quantity}x {item.dishName}
        </Text>
        <Text style={styles.itemPrice}>
          {(item.price * item.quantity).toFixed(2)} €
        </Text>
      </View>
      
      <View style={styles.itemStatus}>
        <Text style={styles.statusIcon}>{getStatusIcon(item.status)}</Text>
        <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
          {getStatusText(item.status)}
        </Text>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backButton}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Commande - Table {tableNumber}</Text>
        <View style={styles.placeholder} />
      </View>

      <View style={styles.content}>
        <Text style={styles.sectionTitle}>Plats commandés ({orderItems.length})</Text>
        
        {orderItems.length === 0 ? (
          <Text style={{ textAlign: 'center', marginVertical: 20, color: colors.muted }}>
            Aucune commande en cours pour cette table
          </Text>
        ) : (
          <FlatList
            data={orderItems}
            renderItem={renderOrderItem}
            keyExtractor={(item) => item.id.toString()}
            scrollEnabled={false}
          />
        )}

        <View style={styles.billContainer}>
          <View style={[styles.billRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>Total:</Text>
            <Text style={styles.totalValue}>{getTotal().toFixed(2)} €</Text>
          </View>
        </View>

        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={[styles.button, styles.addButton]} 
            onPress={handleAddItems}
          >
            <Text style={styles.addButtonText}>
              ➕ Ajouter des plats
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.button, styles.payButton]} 
            onPress={handlePayment}
          >
            <Text style={styles.payButtonText}>
              💳 Payée ({getTotal().toFixed(2)} €)
            </Text>
          </TouchableOpacity>
        </View>
      </View>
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
  title: { fontFamily: fonts.title,
    fontSize: 22,
    color: 'white',
  },
  placeholder: {
    width: 50, // Pour équilibrer le header
  },
  content: {
    flex: 1,
    padding: 20,
  },
  sectionTitle: { fontFamily: fonts.title,
    fontSize: 22,
    color: colors.ink,
    marginBottom: 15,
  },
  orderList: {
    flex: 0,
    maxHeight: 300,
  },
  orderContainer: {
    paddingBottom: 20,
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
    paddingVertical: 8,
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
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.ink,
  },
  buttonContainer: {
    gap: 15,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
  },
  addButton: {
    backgroundColor: colors.primary,
  },
  addButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
  payButton: {
    backgroundColor: colors.success,
  },
  payButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default OrderScreen;