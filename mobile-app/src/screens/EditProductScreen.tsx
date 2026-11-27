import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { showAlert } from '../alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  available: boolean;
}

interface EditProductScreenProps {
  navigation: any;
}

const CATEGORIES = ['plats', 'desserts', 'boissons', 'autres'];

const EditProductScreen: React.FC<EditProductScreenProps> = ({ navigation }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState<Product | null>(null);

  // Champs du formulaire
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('plats');
  const [available, setAvailable] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = () => {
    setLoadingList(true);
    apiFetch(`/api/menu`)
      .then(res => res.json())
      .then(data => setProducts(
        Array.isArray(data)
          ? data.map((item: any) => ({ ...item, price: parseFloat(item.price) }))
          : []
      ))
      .catch(() => {})
      .finally(() => setLoadingList(false));
  };

  const selectProduct = (product: Product) => {
    setSelected(product);
    setName(product.name);
    setDescription(product.description ?? '');
    setPrice(product.price.toString());
    setCategory(product.category);
    setAvailable(product.available);
    setError('');
  };

  const handleSave = async () => {
    if (!selected) return;
    setError('');

    if (!name.trim()) { setError('Le nom est requis'); return; }
    const priceNum = parseFloat(price.replace(',', '.'));
    if (isNaN(priceNum) || priceNum <= 0) { setError('Prix invalide'); return; }

    setSaving(true);
    try {
      const response = await apiFetch(`/api/menu/${selected.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          price: priceNum,
          category,
          available,
        }),
      });

      const data = await response.json();
      if (!response.ok) { setError(data.error || 'Erreur lors de la sauvegarde'); return; }

      showAlert('Modifié', `"${data.name}" a été mis à jour.`, [
        { text: 'OK', onPress: () => { setSelected(null); fetchProducts(); } },
      ]);
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!selected) return;
    showAlert(
      'Supprimer',
      `Supprimer "${selected.name}" du menu ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer', style: 'destructive',
          onPress: async () => {
            try {
              await apiFetch(`/api/menu/${selected.id}`, { method: 'DELETE' });
              setSelected(null);
              fetchProducts();
            } catch {
              setError('Erreur lors de la suppression.');
            }
          },
        },
      ]
    );
  };

  // — Formulaire d'édition —
  if (selected) {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
          <View style={styles.header}>
            <TouchableOpacity onPress={() => setSelected(null)}>
              <Text style={styles.backBtn}>← Liste</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Modifier le produit</Text>
            <View style={{ width: 60 }} />
          </View>

          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.field}>
              <Text style={styles.label}>Nom *</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} placeholderTextColor={colors.placeholder} />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline]}
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={3}
                placeholderTextColor={colors.placeholder}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Prix (€) *</Text>
              <TextInput
                style={styles.input}
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
                placeholderTextColor={colors.placeholder}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Catégorie *</Text>
              <View style={styles.categoryRow}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catBtn, category === cat && styles.catBtnActive]}
                    onPress={() => setCategory(cat)}
                  >
                    <Text style={[styles.catText, category === cat && styles.catTextActive]}>
                      {cat.charAt(0).toUpperCase() + cat.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.field}>
              <TouchableOpacity
                style={[styles.toggleBtn, available ? styles.toggleOn : styles.toggleOff]}
                onPress={() => setAvailable(prev => !prev)}
              >
                <Text style={styles.toggleText}>
                  {available ? '✅ Disponible' : '❌ Indisponible'}
                </Text>
              </TouchableOpacity>
            </View>

            {error !== '' && <Text style={styles.errorText}>{error}</Text>}

            <TouchableOpacity
              style={[styles.saveBtn, saving && styles.btnDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? <ActivityIndicator color="white" /> : <Text style={styles.saveBtnText}>💾 Enregistrer</Text>}
            </TouchableOpacity>

            <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
              <Text style={styles.deleteBtnText}>🗑 Supprimer ce produit</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // — Liste des produits —
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backBtn}>← Retour</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Modifier un produit</Text>
        <View style={{ width: 60 }} />
      </View>

      {loadingList ? (
        <ActivityIndicator style={{ marginTop: 40 }} size="large" color={colors.primary} />
      ) : (
        <FlatList
          data={products}
          keyExtractor={item => item.id.toString()}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.productRow} onPress={() => selectProduct(item)}>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{item.name}</Text>
                <Text style={styles.productMeta}>
                  {item.category} · {item.price.toFixed(2)} €{!item.available ? '  ❌' : ''}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </TouchableOpacity>
          )}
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
  backBtn: { color: 'white', fontSize: 16, width: 60 },
  title: { fontFamily: fonts.title, fontSize: 22, color: 'white' },
  list: { padding: 16 },
  productRow: {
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
  productInfo: { flex: 1 },
  productName: { fontSize: 16, fontWeight: '600', color: colors.ink },
  productMeta: { fontSize: 13, color: colors.muted, marginTop: 3 },
  chevron: { fontSize: 22, color: colors.disabled },
  content: { padding: 24, paddingBottom: 40 },
  field: { marginBottom: 22 },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 8 },
  input: {
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.ink,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    borderWidth: 1,
    borderColor: colors.sandDark,
  },
  inputMultiline: { minHeight: 90, textAlignVertical: 'top' },
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  catBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 2,
    borderColor: 'transparent',
    elevation: 2,
  },
  catBtnActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  catText: { fontSize: 14, fontWeight: '600', color: colors.muted },
  catTextActive: { color: colors.primary },
  toggleBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  toggleOn: { backgroundColor: colors.successLight },
  toggleOff: { backgroundColor: colors.dangerLight },
  toggleText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  errorText: { color: colors.danger, fontSize: 14, marginBottom: 16, textAlign: 'center' },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 12,
    elevation: 4,
  },
  btnDisabled: { opacity: 0.7 },
  saveBtnText: { color: 'white', fontSize: 17, fontWeight: 'bold' },
  deleteBtn: {
    backgroundColor: colors.dangerLight,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  deleteBtnText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
});

export default EditProductScreen;
