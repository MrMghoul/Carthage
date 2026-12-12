import React from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../theme';

// Un choix d'un produit (ex. « Coca » pour « Soda »). id absent = pas encore enregistré.
export interface VariantDraft {
  key: string;
  id?: number;
  name: string;
  price: string; // vide = même prix que le produit
}

let counter = 0;
export const newVariant = (): VariantDraft => ({ key: `new-${Date.now()}-${counter++}`, name: '', price: '' });

// Lit un prix tapé ("2,50", "2.5") ; '' → undefined (prix du produit) ; null si invalide
export const parseDraftPrice = (text: string): number | undefined | null => {
  if (!text.trim()) return undefined;
  const n = Number(text.trim().replace(',', '.'));
  return Number.isFinite(n) && n >= 0 && n <= 10000 ? Math.round(n * 100) / 100 : null;
};

interface Props {
  variants: VariantDraft[];
  onChange: (variants: VariantDraft[]) => void;
  basePrice: string; // prix du produit, affiché comme prix par défaut
  onRemove?: (variant: VariantDraft) => void; // pour confirmer la suppression d'un choix déjà enregistré
}

// Liste modifiable des sous-produits d'un produit
const VariantsEditor: React.FC<Props> = ({ variants, onChange, basePrice, onRemove }) => {
  const update = (key: string, patch: Partial<VariantDraft>) =>
    onChange(variants.map(v => (v.key === key ? { ...v, ...patch } : v)));

  const remove = (variant: VariantDraft) => {
    if (variant.id && onRemove) onRemove(variant);
    else onChange(variants.filter(v => v.key !== variant.key));
  };

  const defaultPrice = basePrice.trim() ? `${basePrice.trim()} €` : 'Prix';

  return (
    <View>
      {variants.map((v, index) => (
        <View key={v.key} style={styles.row}>
          <TextInput
            style={[styles.input, styles.nameInput]}
            value={v.name}
            onChangeText={name => update(v.key, { name })}
            placeholder={index === 0 ? 'ex: Coca' : 'Nom du choix'}
            placeholderTextColor={colors.placeholder}
            accessibilityLabel={`Nom du choix ${index + 1}`}
          />
          <TextInput
            style={[styles.input, styles.priceInput]}
            value={v.price}
            onChangeText={price => update(v.key, { price })}
            placeholder={defaultPrice}
            placeholderTextColor={colors.placeholder}
            keyboardType="decimal-pad"
            accessibilityLabel={`Prix du choix ${index + 1}`}
          />
          <TouchableOpacity
            style={styles.removeBtn}
            onPress={() => remove(v)}
            accessibilityLabel={`Retirer le choix ${v.name || index + 1}`}
          >
            <Text style={styles.removeText}>✕</Text>
          </TouchableOpacity>
        </View>
      ))}

      <TouchableOpacity style={styles.addBtn} onPress={() => onChange([...variants, newVariant()])}>
        <Text style={styles.addText}>+ Ajouter un choix</Text>
      </TouchableOpacity>
      <Text style={styles.hint}>Prix vide = même prix que le produit.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  input: {
    backgroundColor: 'white',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.sandDark,
  },
  // minWidth 0 : sur le web, un champ refuse sinon de rétrécir et pousse la croix hors de l'écran
  nameInput: { flex: 1, minWidth: 0 },
  priceInput: { width: 96, minWidth: 0 },
  removeBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { color: colors.danger, fontSize: 16, fontWeight: '700' },
  addBtn: {
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  addText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  hint: { fontSize: 13, color: colors.muted, marginTop: 8 },
});

export default VariantsEditor;
