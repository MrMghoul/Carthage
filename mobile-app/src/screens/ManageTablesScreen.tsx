import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { showAlert } from '../alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';

interface Table {
  id: number;
  number: string;
  capacity: number;
}

interface ManageTablesScreenProps {
  navigation: any;
}

const ManageTablesScreen: React.FC<ManageTablesScreenProps> = ({ navigation }) => {
  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal ajout / édition
  const [modalVisible, setModalVisible] = useState(false);
  const [editingTable, setEditingTable] = useState<Table | null>(null);
  const [number, setNumber] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchTables();
  }, []);

  const fetchTables = () => {
    setLoading(true);
    apiFetch(`/api/tables`)
      .then(res => res.json())
      .then(data => setTables(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  const openAdd = () => {
    setEditingTable(null);
    setNumber('');
    setCapacity('4');
    setError('');
    setModalVisible(true);
  };

  const openEdit = (table: Table) => {
    setEditingTable(table);
    setNumber(table.number);
    setCapacity(table.capacity.toString());
    setError('');
    setModalVisible(true);
  };

  const handleSave = async () => {
    setError('');
    if (!number.trim()) { setError('Le numéro est requis'); return; }
    const cap = parseInt(capacity, 10);
    if (isNaN(cap) || cap < 1) { setError('Capacité invalide'); return; }

    setSaving(true);
    try {
      const url = editingTable
        ? `/api/tables/${editingTable.id}`
        : `/api/tables`;
      const method = editingTable ? 'PUT' : 'POST';

      const response = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ number: number.trim(), capacity: cap }),
      });
      const data = await response.json();

      if (!response.ok) { setError(data.error || 'Erreur'); return; }

      setModalVisible(false);
      fetchTables();
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (table: Table) => {
    showAlert(
      'Supprimer la table',
      `Supprimer la table "${table.number}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer', style: 'destructive',
          onPress: async () => {
            await apiFetch(`/api/tables/${table.id}`, { method: 'DELETE' });
            fetchTables();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Gérer les tables</Text>
        <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
          <Text style={styles.addBtnText}>+ Ajouter</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <FlatList
          data={tables}
          keyExtractor={item => item.id.toString()}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>Aucune table. Appuyez sur "+ Ajouter".</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowNumber}>{item.number}</Text>
                <Text style={styles.rowCapacity}>👥 {item.capacity} place{item.capacity > 1 ? 's' : ''}</Text>
              </View>
              <View style={styles.rowActions}>
                <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
                  <Text style={styles.editBtnText}>✏️</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
                  <Text style={styles.deleteBtnText}>🗑</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      {/* Modal ajout / édition */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editingTable ? 'Modifier la table' : 'Nouvelle table'}
            </Text>

            <Text style={styles.fieldLabel}>Numéro / nom</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: T7, Terrasse 2, Bar3"
              placeholderTextColor={colors.placeholder}
              value={number}
              onChangeText={setNumber}
              autoCapitalize="characters"
            />

            <Text style={styles.fieldLabel}>Capacité (places)</Text>
            <TextInput
              style={styles.input}
              placeholder="4"
              placeholderTextColor={colors.placeholder}
              value={capacity}
              onChangeText={setCapacity}
              keyboardType="number-pad"
            />

            {error !== '' && <Text style={styles.errorText}>{error}</Text>}

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving
                  ? <ActivityIndicator color="white" />
                  : <Text style={styles.saveBtnText}>Enregistrer</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  addBtn: {
    backgroundColor: colors.success,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addBtnText: { color: 'white', fontWeight: '700', fontSize: 13 },
  list: { padding: 16 },
  empty: { textAlign: 'center', color: colors.muted, marginTop: 40, fontSize: 15 },
  row: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  rowInfo: { flex: 1 },
  rowNumber: { fontSize: 17, fontWeight: '700', color: colors.ink },
  rowCapacity: { fontSize: 13, color: colors.muted, marginTop: 3 },
  rowActions: { flexDirection: 'row', gap: 8 },
  editBtn: {
    backgroundColor: colors.primaryLight,
    padding: 8,
    borderRadius: 8,
  },
  editBtnText: { fontSize: 18 },
  deleteBtn: {
    backgroundColor: colors.dangerLight,
    padding: 8,
    borderRadius: 8,
  },
  deleteBtnText: { fontSize: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 34,
  },
  modalTitle: { fontFamily: fonts.title,
    fontSize: 22,
    color: colors.ink,
    marginBottom: 20,
    textAlign: 'center',
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.sand,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
    color: colors.ink,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.sandDark,
  },
  errorText: { color: colors.danger, fontSize: 13, marginBottom: 12, textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.sandDark,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: colors.muted },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 15, fontWeight: '700', color: 'white' },
});

export default ManageTablesScreen;
