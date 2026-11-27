import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_URL } from '../config';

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
    fetch(`${API_URL}/api/tables`)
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
        ? `${API_URL}/api/tables/${editingTable.id}`
        : `${API_URL}/api/tables`;
      const method = editingTable ? 'PUT' : 'POST';

      const response = await fetch(url, {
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
    Alert.alert(
      'Supprimer la table',
      `Supprimer la table "${table.number}" ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer', style: 'destructive',
          onPress: async () => {
            await fetch(`${API_URL}/api/tables/${table.id}`, { method: 'DELETE' });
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
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color="#3498db" />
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
              placeholderTextColor="#aaa"
              value={number}
              onChangeText={setNumber}
              autoCapitalize="characters"
            />

            <Text style={styles.fieldLabel}>Capacité (places)</Text>
            <TextInput
              style={styles.input}
              placeholder="4"
              placeholderTextColor="#aaa"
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
  container: { flex: 1, backgroundColor: '#f8f9fa' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#2c3e50',
  },
  backBtn: { color: 'white', fontSize: 16 },
  title: { fontSize: 18, fontWeight: 'bold', color: 'white' },
  addBtn: {
    backgroundColor: '#2ecc71',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addBtnText: { color: 'white', fontWeight: '700', fontSize: 13 },
  list: { padding: 16 },
  empty: { textAlign: 'center', color: '#7f8c8d', marginTop: 40, fontSize: 15 },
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
  rowNumber: { fontSize: 17, fontWeight: '700', color: '#2c3e50' },
  rowCapacity: { fontSize: 13, color: '#7f8c8d', marginTop: 3 },
  rowActions: { flexDirection: 'row', gap: 8 },
  editBtn: {
    backgroundColor: '#ebf5fb',
    padding: 8,
    borderRadius: 8,
  },
  editBtnText: { fontSize: 18 },
  deleteBtn: {
    backgroundColor: '#fadbd8',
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
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 20,
    textAlign: 'center',
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
    color: '#2c3e50',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#ecf0f1',
  },
  errorText: { color: '#e74c3c', fontSize: 13, marginBottom: 12, textAlign: 'center' },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#ecf0f1',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelBtnText: { fontSize: 15, fontWeight: '600', color: '#7f8c8d' },
  saveBtn: {
    flex: 1,
    backgroundColor: '#3498db',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 15, fontWeight: '700', color: 'white' },
});

export default ManageTablesScreen;
