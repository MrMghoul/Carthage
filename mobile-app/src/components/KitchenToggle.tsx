import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors } from '../theme';

interface Props {
  value: boolean;
  onChange: (value: boolean) => void;
}

// Case « À préparer en cuisine » d'un produit : s'il est coché, le produit part sur les bons de cuisine
const KitchenToggle: React.FC<Props> = ({ value, onChange }) => (
  <TouchableOpacity
    style={[styles.box, value && styles.boxOn]}
    onPress={() => onChange(!value)}
    accessibilityRole="checkbox"
    accessibilityState={{ checked: value }}
  >
    <Text style={styles.check}>{value ? '☑' : '☐'}</Text>
    <View style={{ flex: 1 }}>
      <Text style={styles.title}>🍲 À préparer en cuisine</Text>
      <Text style={styles.hint}>
        {value
          ? 'Apparaît sur l’écran Cuisine quand il est commandé.'
          : 'Servi directement en salle (boissons, pâtisseries prêtes…).'}
      </Text>
    </View>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.sandDark,
  },
  boxOn: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  check: { fontSize: 24, color: colors.primary },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  hint: { fontSize: 13, color: colors.muted, marginTop: 2 },
});

export default KitchenToggle;
