import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import { showAlert } from '../alert';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';

interface Table {
  id: number;
  number: string;
  capacity: number;
  status: 'libre' | 'occupée' | 'en_attente';
  orderTotal: number;
  readyCount: number; // plats prêts en cuisine, pas encore vus par un serveur
}

interface WaiterScreenProps {
  navigation: any;
}

const WaiterScreen: React.FC<WaiterScreenProps> = ({ navigation }) => {
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);

  // silent : rafraîchissement automatique, sans roue de chargement
  const fetchTables = useCallback((silent = false) => {
    if (!silent) setLoading(true);
    Promise.all([
      apiFetch(`/api/tables`).then(r => r.json()),
      apiFetch(`/api/orders/all`).then(r => r.json()),
    ])
      .then(([tablesData, ordersData]) => {
        if (Array.isArray(tablesData)) {
          const ordersByTable: Record<number, any> = {};
          if (Array.isArray(ordersData)) {
            ordersData.forEach((o: any) => { ordersByTable[o.table_id] = o; });
          }
          setTables(tablesData.map((t: any) => {
            const order = ordersByTable[t.id];
            return {
              ...t,
              status: order ? 'occupée' as const : 'libre' as const,
              orderTotal: order ? parseFloat(order.total) : 0,
              readyCount: order ? Number(order.ready_count) || 0 : 0,
            };
          }));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchTables();
    const unsubscribe = navigation.addListener?.('focus', () => fetchTables());
    // Toutes les 10 s : les plats que la cuisine vient de terminer apparaissent sur les tables
    const refresh = setInterval(() => fetchTables(true), 10000);
    return () => { unsubscribe?.(); clearInterval(refresh); };
  }, [fetchTables, navigation]);

  const getTableStatusColor = (status: string) => {
    switch (status) {
      case 'libre': return colors.success;
      case 'occupée': return colors.danger;
      case 'en_attente': return colors.warning;
      default: return colors.mutedLight;
    }
  };

  const getTableStatusIcon = (status: string) => {
    switch (status) {
      case 'libre': return '✅';
      case 'occupée': return '🍽️';
      case 'en_attente': return '⏰';
      default: return '❓';
    }
  };

  const handleTablePress = (table: Table) => {
    if (table.status === 'libre') {
      // Ouvrir interface de prise de commande
      navigation.navigate('Menu', { tableId: table.id, tableNumber: table.number });
    } else if (table.status === 'occupée') {
      // Voir les détails de la commande ou ajouter des items
      navigation.navigate('Order', { tableId: table.id, tableNumber: table.number });
    } else {
      showAlert('Table en attente', 'Cette table attend le service.');
    }
  };

  const renderTable = ({ item }: { item: Table }) => (
    <TouchableOpacity 
      style={[styles.tableRow, { borderLeftColor: getTableStatusColor(item.status) }]}
      onPress={() => handleTablePress(item)}
    >
      <View style={styles.tableLeft}>
        <Text style={styles.statusIcon}>{getTableStatusIcon(item.status)}</Text>
        <Text style={styles.tableNumber}>{item.number}</Text>
        {item.readyCount > 0 && (
          <View style={styles.readyBadge} accessibilityLabel={`${item.readyCount} plats prêts à servir`}>
            <Text style={styles.readyBadgeText}>
              🍽️ {item.readyCount} prêt{item.readyCount > 1 ? 's' : ''}
            </Text>
          </View>
        )}
      </View>

      <Text style={[styles.status, { color: getTableStatusColor(item.status) }]}>
        {item.status.toUpperCase()}
      </Text>

      <Text style={styles.total}>
        {item.orderTotal > 0 ? `${item.orderTotal.toFixed(2)} €` : '—'}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.sectionTitle}>Tables du restaurant</Text>

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            data={tables}
            renderItem={renderTable}
            keyExtractor={(item) => item.id.toString()}
            style={styles.tablesList}
            contentContainerStyle={styles.tablesContainer}
            ListEmptyComponent={
              <Text style={{ textAlign: 'center', color: colors.muted, marginTop: 40 }}>
                Aucune table configurée.
              </Text>
            }
          />
        )}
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
    backgroundColor: colors.primary,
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
  tablesList: {
    flex: 1,
  },
  tablesContainer: {
    paddingBottom: 20,
  },
  tableRow: {
    backgroundColor: 'white',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 8,
    borderLeftWidth: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  readyBadge: {
    marginLeft: 10,
    backgroundColor: colors.success,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  readyBadgeText: { color: 'white', fontSize: 12, fontWeight: '800' },
  tableLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  tableNumber: {
    fontSize: 17,
    fontWeight: 'bold',
    color: colors.ink,
    marginLeft: 10,
  },
  statusIcon: {
    fontSize: 20,
  },
  status: {
    fontSize: 12,
    fontWeight: '600',
    width: 76,
    textAlign: 'center',
  },
  total: {
    fontSize: 15,
    fontWeight: 'bold',
    color: colors.ink,
    minWidth: 70,
    textAlign: 'right',
  },
});

export default WaiterScreen;