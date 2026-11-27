import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
} from 'react-native';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';

interface OrderItem {
  id: number;
  dishName: string;
  quantity: number;
  specialInstructions?: string;
  status: 'en_attente' | 'en_cours' | 'terminé';
}

interface KitchenOrder {
  id: number;
  tableNumber: string;
  orderTime: string;
  items: OrderItem[];
  priority: 'normale' | 'urgente';
}

interface KitchenScreenProps {
  navigation: any;
}

const KitchenScreen: React.FC<KitchenScreenProps> = ({ navigation: _navigation }) => {
  const [orders, setOrders] = useState<KitchenOrder[]>([]);

  useEffect(() => {
    // Récupérer les commandes en cours depuis le backend
    const fetchOrders = async () => {
      try {
        const response = await apiFetch(`/api/orders/all`);
        const data = await response.json();
        const formattedOrders = data.map((order: any) => ({
        id: order.id,
        tableNumber: order.table_number, // adaptation ici
        orderTime: new Date(order.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        priority: order.priority || 'normale',
        items: order.items.map((item: any) => ({
          id: item.id,
          dishName: item.name, // adaptation ici
          quantity: item.quantity,
          status: item.status || 'en_attente',
          specialInstructions: item.special_instructions
        }))
      }));

      setOrders(formattedOrders);
    } catch (error) {
      console.error('[KITCHEN] Erreur lors du chargement des commandes:', error);
    }
  };

  fetchOrders();
  }, []);


  const getStatusColor = (status: string) => {
    switch (status) {
      case 'en_attente': return colors.danger;
      case 'en_cours': return colors.warning;
      case 'terminé': return colors.success;
      default: return colors.mutedLight;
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

  const getPriorityColor = (priority: string) => {
    return priority === 'urgente' ? colors.danger : colors.primary;
  };

  const handleItemStatusChange = (orderId: number, itemId: number) => {
    setOrders(prevOrders => 
      prevOrders.map(order => 
        order.id === orderId 
          ? {
              ...order,
              items: order.items.map(item => 
                item.id === itemId 
                  ? { 
                      ...item, 
                      status: item.status === 'en_attente' ? 'en_cours' : 
                              item.status === 'en_cours' ? 'terminé' : 'en_attente'
                    }
                  : item
              )
            }
          : order
      )
    );
  };

  const renderOrderItem = (item: OrderItem, orderId: number) => (
    <TouchableOpacity 
      key={item.id}
      style={[styles.orderItem, { borderLeftColor: getStatusColor(item.status) }]}
      onPress={() => handleItemStatusChange(orderId, item.id)}
    >
      <View style={styles.itemHeader}>
        <Text style={styles.itemName}>
          {item.quantity}x {item.dishName}
        </Text>
        <View style={styles.statusContainer}>
          <Text style={styles.statusIcon}>{getStatusIcon(item.status)}</Text>
          <Text style={[styles.itemStatus, { color: getStatusColor(item.status) }]}>
            {item.status.replace('_', ' ').toUpperCase()}
          </Text>
        </View>
      </View>
      
      {item.specialInstructions && (
        <Text style={styles.instructions}>
          📝 {item.specialInstructions}
        </Text>
      )}
    </TouchableOpacity>
  );

  const renderOrder = ({ item }: { item: KitchenOrder }) => (
    <View style={[styles.orderCard, { borderTopColor: getPriorityColor(item.priority) }]}>
      <View style={styles.orderHeader}>
        <View>
          <Text style={styles.tableNumber}>Table {item.tableNumber}</Text>
          <Text style={styles.orderTime}>Commande: {item.orderTime}</Text>
        </View>
        
        {item.priority === 'urgente' && (
          <View style={styles.urgentBadge}>
            <Text style={styles.urgentText}>🚨 URGENT</Text>
          </View>
        )}
      </View>

      <View style={styles.itemsList}>
        {item.items.map(orderItem => renderOrderItem(orderItem, item.id))}
      </View>
      
      <View style={styles.orderProgress}>
        <Text style={styles.progressText}>
          Terminés: {item.items.filter(i => i.status === 'terminé').length} / {item.items.length}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.sectionTitle}>
          Commandes en cours ({orders.length})
        </Text>
        
        <FlatList
          data={orders}
          renderItem={renderOrder}
          keyExtractor={(item) => item.id.toString()}
          style={styles.ordersList}
          contentContainerStyle={styles.ordersContainer}
          showsVerticalScrollIndicator={false}
        />
      </View>
    </View>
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
    backgroundColor: colors.danger,
  },
  title: { fontFamily: fonts.title,
    fontSize: 24,
    color: 'white',
  },
  logoutButton: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  logoutText: {
    color: 'white',
    fontSize: 14,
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
  ordersList: {
    flex: 1,
  },
  ordersContainer: {
    paddingBottom: 20,
  },
  orderCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 15,
    marginBottom: 15,
    borderTopWidth: 4,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  tableNumber: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.ink,
  },
  orderTime: {
    fontSize: 14,
    color: colors.muted,
  },
  urgentBadge: {
    backgroundColor: colors.danger,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 15,
  },
  urgentText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  itemsList: {
    marginBottom: 15,
  },
  orderItem: {
    backgroundColor: colors.sand,
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderLeftWidth: 4,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    flex: 1,
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIcon: {
    fontSize: 16,
    marginRight: 5,
  },
  itemStatus: {
    fontSize: 12,
    fontWeight: '600',
  },
  instructions: {
    fontSize: 14,
    color: colors.warning,
    marginTop: 5,
    fontStyle: 'italic',
  },
  orderProgress: {
    backgroundColor: colors.sandDark,
    padding: 10,
    borderRadius: 8,
  },
  progressText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
});

export default KitchenScreen;