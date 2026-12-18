import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { showAlert } from '../alert';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiFetch } from '../api';
import { colors, fonts } from '../theme';
import KitchenToggle from '../components/KitchenToggle';
import VariantsEditor, { VariantDraft, newVariant, parseDraftPrice } from '../components/VariantsEditor';

interface AddProductScreenProps {
  navigation: any;
}

const CATEGORIES = ['plats', 'desserts', 'boissons', 'autres'];

const AddProductScreen: React.FC<AddProductScreenProps> = ({ navigation }) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('plats');
  // À préparer en cuisine : suit la catégorie (tout sauf les boissons) tant qu'on n'y a pas touché
  const [kitchen, setKitchen] = useState(true);
  const [kitchenTouched, setKitchenTouched] = useState(false);
  const chooseCategory = (cat: string) => {
    setCategory(cat);
    if (!kitchenTouched) setKitchen(cat !== 'boissons');
  };
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Sous-produits (ex. Soda → Coca, Oasis ; Beignet → sucre, miel, nature)
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<VariantDraft[]>([newVariant(), newVariant()]);

  const handleSubmit = async () => {
    setError('');

    if (!name.trim()) {
      setError('Le nom du produit est requis');
      return;
    }
    const priceNum = parseFloat(price.replace(',', '.'));
    if (isNaN(priceNum) || priceNum <= 0) {
      setError('Entrez un prix valide (ex: 5.50)');
      return;
    }

    const filled = hasVariants ? variants.filter(v => v.name.trim()) : [];
    if (hasVariants && filled.length === 0) {
      setError('Ajoutez au moins un choix (ex: Coca)');
      return;
    }
    const variantPayload = [];
    for (const v of filled) {
      const p = parseDraftPrice(v.price);
      if (p === null) {
        setError(`Prix invalide pour « ${v.name.trim()} »`);
        return;
      }
      variantPayload.push({ name: v.name.trim(), ...(p === undefined ? {} : { price: p }) });
    }

    setLoading(true);
    try {
      const response = await apiFetch(`/api/menu`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          price: priceNum,
          category,
          kitchen,
          ...(hasVariants ? { variants: variantPayload } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || 'Erreur lors de la création');
        return;
      }

      const choices = Array.isArray(data.variants) && data.variants.length > 0
        ? ` avec ${data.variants.length} choix (${data.variants.map((v: any) => v.name).join(', ')})`
        : '';
      showAlert(
        'Produit ajouté',
        `"${data.name}" a été ajouté au menu${choices}.`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.backBtn}>← Retour</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Ajouter un produit</Text>
          <View style={{ width: 60 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Nom */}
          <View style={styles.field}>
            <Text style={styles.label}>Nom du produit *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: Couscous Royal"
              placeholderTextColor={colors.placeholder}
              value={name}
              onChangeText={setName}
            />
          </View>

          {/* Description */}
          <View style={styles.field}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.inputMultiline]}
              placeholder="Ingrédients, allergènes..."
              placeholderTextColor={colors.placeholder}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
            />
          </View>

          {/* Prix */}
          <View style={styles.field}>
            <Text style={styles.label}>Prix (€) *</Text>
            <TextInput
              style={styles.input}
              placeholder="ex: 12.50"
              placeholderTextColor={colors.placeholder}
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
            />
          </View>

          {/* Catégorie */}
          <View style={styles.field}>
            <Text style={styles.label}>Catégorie *</Text>
            <View style={styles.categoryRow}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catBtn, category === cat && styles.catBtnActive]}
                  onPress={() => chooseCategory(cat)}
                >
                  <Text style={[styles.catText, category === cat && styles.catTextActive]}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Cuisine */}
          <View style={styles.field}>
            <KitchenToggle value={kitchen} onChange={v => { setKitchen(v); setKitchenTouched(true); }} />
          </View>

          {/* Sous-produits */}
          <View style={styles.field}>
            <TouchableOpacity
              style={[styles.variantToggle, hasVariants && styles.variantToggleOn]}
              onPress={() => setHasVariants(v => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: hasVariants }}
            >
              <Text style={styles.variantToggleBox}>{hasVariants ? '☑' : '☐'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.variantToggleTitle}>Ce produit a des choix</Text>
                <Text style={styles.variantToggleHint}>Ex. Soda → Coca, Oasis · Beignet → sucre, miel, nature</Text>
              </View>
            </TouchableOpacity>
            {hasVariants && (
              <View style={{ marginTop: 14 }}>
                <VariantsEditor variants={variants} onChange={setVariants} basePrice={price} />
              </View>
            )}
          </View>

          {error !== '' && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity
            style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color="white" />
              : <Text style={styles.submitBtnText}>✅ Ajouter au menu</Text>
            }
          </TouchableOpacity>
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
    backgroundColor: colors.ink,
  },
  backBtn: {
    color: 'white',
    fontSize: 16,
    width: 60,
  },
  title: { fontFamily: fonts.title,
    fontSize: 22,
    color: 'white',
  },
  content: {
    padding: 24,
    paddingBottom: 40,
  },
  field: {
    marginBottom: 22,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 8,
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.ink,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
    borderWidth: 1,
    borderColor: colors.sandDark,
  },
  inputMultiline: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  catBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 2,
    borderColor: 'transparent',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  catBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  catText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.muted,
  },
  catTextActive: {
    color: colors.primary,
  },
  errorText: {
    color: colors.danger,
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  variantToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.sandDark,
  },
  variantToggleOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  variantToggleBox: { fontSize: 24, color: colors.primary },
  variantToggleTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  variantToggleHint: { fontSize: 13, color: colors.muted, marginTop: 2 },
  submitBtn: {
    backgroundColor: colors.success,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 8,
    shadowColor: colors.success,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
});

export default AddProductScreen;
