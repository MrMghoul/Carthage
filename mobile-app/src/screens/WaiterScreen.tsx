import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { apiFetch } from '../api';
import { useUser } from '../context/UserContext';
import { colors, fonts, radius, type } from '../theme';
import { Card, Pill, SectionLabel } from '../components/ui';

interface Table {
  id: number;
  number: string;
  capacity: number;
  status: 'libre' | 'occupée';
  orderTotal: number;
  readyCount: number; // plats prêts en cuisine, pas encore vus par un serveur
}

interface WaiterScreenProps {
  navigation: any;
}

const euros = (value: number) => `${value.toFixed(2).replace('.', ',')} €`;

const WaiterScreen: React.FC<WaiterScreenProps> = ({ navigation }) => {
  const { user } = useUser();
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

  const open = (table: Table) => {
    navigation.navigate(table.status === 'libre' ? 'Menu' : 'Order', { tableId: table.id, tableNumber: table.number });
  };

  // Tables avec des plats prêts en premier
  const busy = tables.filter(t => t.status === 'occupée').sort((a, b) => b.readyCount - a.readyCount);
  const free = tables.filter(t => t.status === 'libre');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.titleRow}>
        <View>
          {!!user?.username && <SectionLabel>Bonjour {user.username}</SectionLabel>}
          <Text style={styles.title}>Tables</Text>
        </View>
        {!loading && tables.length > 0 && (
          <Text style={styles.summary}>
            <Text style={styles.summaryStrong}>{busy.length}</Text> occupée{busy.length > 1 ? 's' : ''} ·{' '}
            <Text style={styles.summaryStrong}>{free.length}</Text> libre{free.length > 1 ? 's' : ''}
          </Text>
        )}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : tables.length === 0 ? (
        <Text style={styles.empty}>Aucune table configurée.</Text>
      ) : (
        <>
          {busy.map(table => (
            <TouchableOpacity
              key={table.id}
              activeOpacity={0.8}
              onPress={() => open(table)}
              accessibilityRole="button"
              accessibilityLabel={`Table ${table.number}, occupée, ${euros(table.orderTotal)}${table.readyCount ? `, ${table.readyCount} plats prêts` : ''}`}
            >
              <Card style={[styles.busyCard, table.readyCount > 0 && styles.busyCardReady]}>
                <View style={styles.badge}><Text style={styles.badgeText} numberOfLines={1}>{table.number}</Text></View>
                <View style={styles.busyInfo}>
                  <View style={styles.busyTitleRow}>
                    <Text style={styles.busyTitle} numberOfLines={1}>Table {table.number}</Text>
                    {table.readyCount > 0 ? (
                      <Pill tone="solidSuccess" label={`${table.readyCount} prêt${table.readyCount > 1 ? 's' : ''}`} />
                    ) : (
                      <Pill tone="info" label="Occupée" />
                    )}
                  </View>
                  <Text style={type.small}>{table.capacity} place{table.capacity > 1 ? 's' : ''}</Text>
                </View>
                <Text style={styles.total}>{euros(table.orderTotal)}</Text>
              </Card>
            </TouchableOpacity>
          ))}

          {free.length > 0 && (
            <>
              <SectionLabel style={{ marginTop: 10, marginBottom: 2 }}>Libres</SectionLabel>
              <View style={styles.freeGrid}>
                {free.map(table => (
                  <TouchableOpacity
                    key={table.id}
                    style={styles.freeTile}
                    onPress={() => open(table)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityLabel={`Table ${table.number}, libre`}
                  >
                    <Text style={styles.freeNumber} numberOfLines={1}>{table.number}</Text>
                    <Text style={styles.freeLabel}>Libre</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand },
  content: { padding: 16, paddingBottom: 32, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 6, marginBottom: 6 },
  title: { ...type.title, fontSize: 32, marginTop: 2 },
  summary: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, paddingBottom: 6 },
  summaryStrong: { fontFamily: fonts.bold, color: colors.ink },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40, fontFamily: fonts.body, fontSize: 15 },
  busyCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  busyCardReady: { borderColor: colors.success, borderWidth: 1.5 },
  badge: {
    minWidth: 48, height: 48, paddingHorizontal: 6, borderRadius: radius.md, backgroundColor: colors.ink,
    alignItems: 'center', justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.bold, fontSize: 16, color: '#FFFFFF' },
  busyInfo: { flex: 1, gap: 5 },
  busyTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  busyTitle: { ...type.item },
  total: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  freeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  freeTile: {
    width: '31%', // 3 par ligne, sans étirer la dernière
    height: 72,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#BFD3C8',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  freeNumber: { fontFamily: fonts.bold, fontSize: 17, color: colors.ink },
  freeLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.success },
});

export default WaiterScreen;
