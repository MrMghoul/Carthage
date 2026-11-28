import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SectionList,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../api';
import { showAlert } from '../alert';
import { useUser } from '../context/UserContext';
import { colors, fonts } from '../theme';

interface Account {
  id: number;
  username: string;
  roles: string[];
  approved: boolean;
  is_admin: boolean;
  created_at: string;
}

interface ManageUsersScreenProps {
  navigation: any;
}

const roleLabel = (roles: string[]) =>
  roles.map(r => (r === 'serveur' ? 'Service' : r === 'cuisine' ? 'Cuisine' : r)).join(' · ');

// Écran du gérant : valider les demandes de compte et supprimer des comptes
const ManageUsersScreen: React.FC<ManageUsersScreenProps> = ({ navigation }) => {
  const { user } = useUser();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const fetchAccounts = useCallback(() => {
    setLoading(true);
    apiFetch('/api/users')
      .then(res => (res.ok ? res.json() : []))
      .then(data => setAccounts(Array.isArray(data) ? data : []))
      .catch(() => showAlert('Erreur', 'Impossible de charger les comptes.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  const approve = async (account: Account) => {
    setBusyId(account.id);
    try {
      const res = await apiFetch(`/api/users/${account.id}/approve`, { method: 'PUT' });
      if (!res.ok) throw new Error();
      fetchAccounts();
    } catch {
      showAlert('Erreur', 'Impossible de valider ce compte.');
    } finally {
      setBusyId(null);
    }
  };

  const remove = (account: Account) => {
    const pending = !account.approved;
    showAlert(
      pending ? 'Refuser la demande' : 'Supprimer le compte',
      pending
        ? `Refuser la demande de « ${account.username} » ?`
        : `Supprimer définitivement le compte « ${account.username} » ? Cette personne ne pourra plus se connecter.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: pending ? 'Refuser' : 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            setBusyId(account.id);
            try {
              const res = await apiFetch(`/api/users/${account.id}`, { method: 'DELETE' });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data.error);
              fetchAccounts();
            } catch (e: any) {
              showAlert('Erreur', e?.message || "L'opération a échoué.");
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const pending = accounts.filter(a => !a.approved);
  const active = accounts.filter(a => a.approved);
  const sections = [
    ...(pending.length > 0 ? [{ title: `En attente de validation (${pending.length})`, data: pending }] : []),
    { title: `Comptes actifs (${active.length})`, data: active },
  ];

  const renderAccount = ({ item }: { item: Account }) => {
    const isMe = item.id === user?.id;
    const busy = busyId === item.id;
    return (
      <View style={[styles.row, !item.approved && styles.rowPending]}>
        <View style={styles.rowInfo}>
          <Text style={styles.rowName}>
            {item.username}
            {isMe ? ' (vous)' : ''}
          </Text>
          <Text style={styles.rowRoles}>
            {item.is_admin ? 'Gérant · ' : ''}
            {roleLabel(item.roles)}
          </Text>
        </View>
        {busy ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <View style={styles.rowActions}>
            {!item.approved && (
              <TouchableOpacity
                style={styles.approveBtn}
                onPress={() => approve(item)}
                accessibilityLabel={`Valider ${item.username}`}
              >
                <Text style={styles.approveBtnText}>Valider</Text>
              </TouchableOpacity>
            )}
            {!isMe && (
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => remove(item)}
                accessibilityLabel={item.approved ? `Supprimer ${item.username}` : `Refuser ${item.username}`}
              >
                <Text style={styles.deleteBtnText}>{item.approved ? '🗑' : 'Refuser'}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Gérer les comptes</Text>
        <TouchableOpacity onPress={fetchAccounts} accessibilityLabel="Actualiser">
          <Text style={styles.backBtn}>↻</Text>
        </TouchableOpacity>
      </View>

      {loading && accounts.length === 0 ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={item => item.id.toString()}
          contentContainerStyle={styles.list}
          renderSectionHeader={({ section }) => <Text style={styles.sectionTitle}>{section.title}</Text>}
          renderItem={renderAccount}
          stickySectionHeadersEnabled={false}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.sand },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: colors.ink,
  },
  backBtn: { color: 'white', fontSize: 16 },
  title: { fontFamily: fonts.title, fontSize: 22, color: 'white' },
  list: { padding: 16 },
  sectionTitle: {
    fontFamily: fonts.title,
    fontSize: 20,
    color: colors.ink,
    marginTop: 8,
    marginBottom: 10,
  },
  row: {
    backgroundColor: colors.ivory,
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.sandDark,
  },
  rowPending: {
    borderColor: colors.warning,
    borderWidth: 1.5,
  },
  rowInfo: { flex: 1 },
  rowName: { fontSize: 17, fontWeight: '700', color: colors.ink },
  rowRoles: { fontSize: 13, color: colors.muted, marginTop: 3 },
  rowActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  approveBtn: {
    backgroundColor: colors.success,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  approveBtnText: { color: 'white', fontWeight: '700', fontSize: 14 },
  deleteBtn: {
    backgroundColor: colors.dangerLight,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  deleteBtnText: { color: colors.danger, fontWeight: '700', fontSize: 14 },
});

export default ManageUsersScreen;
