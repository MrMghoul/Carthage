import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { colors, fonts } from '../theme';
import { Ornament } from './Zellige';

// Médaillon « Carthage », repris du couvercle des boîtes de pâtisserie
const CarthageBrand: React.FC<{ subtitle?: string }> = ({ subtitle }) => (
  <View style={styles.container}>
    <View style={styles.medallion}>
      <Text style={styles.kicker}>PÂTISSERIE TUNISIENNE</Text>
      <Text style={styles.arabic}>قرطاج</Text>
      <Text style={styles.name}>Carthage</Text>
      <Ornament width={110} />
      <Text style={styles.founded}>Maison fondée en 1968</Text>
      <Text style={styles.address}>5 rue Saint-François · Vieux-Nice</Text>
    </View>
    {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginBottom: 28,
  },
  medallion: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 22,
    paddingHorizontal: 26,
    backgroundColor: colors.sand,
    borderWidth: 2.5,
    borderColor: colors.ink,
    // double cadre comme sur les boîtes
    outlineWidth: 2.5,
    outlineColor: colors.ink,
    outlineStyle: 'solid',
    outlineOffset: 5,
  },
  kicker: {
    fontFamily: fonts.label,
    fontSize: 11,
    letterSpacing: 4,
    color: colors.ink,
  },
  arabic: {
    fontFamily: fonts.arabic,
    fontSize: 30,
    lineHeight: 42,
    color: colors.primary,
  },
  name: {
    fontFamily: fonts.title,
    fontSize: 56,
    lineHeight: 58,
    color: colors.ink,
  },
  founded: {
    fontFamily: fonts.titleItalic,
    fontSize: 20,
    color: colors.ink,
  },
  address: {
    fontFamily: fonts.label,
    fontSize: 11,
    letterSpacing: 1,
    color: colors.ink,
    marginTop: 2,
  },
  subtitle: {
    marginTop: 26,
    fontFamily: fonts.titleItalic,
    fontSize: 22,
    color: colors.primary,
  },
});

export default CarthageBrand;
