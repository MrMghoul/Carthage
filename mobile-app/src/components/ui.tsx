import React from 'react';
import {
  View, Text, TouchableOpacity, ActivityIndicator, StyleSheet, ViewStyle, StyleProp, TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon, { IconName } from './Icon';
import { colors, fonts, radius, BUTTON_HEIGHT } from '../theme';

// Composants communs de la nouvelle interface Carthage (voir la maquette)

// ── Bouton ──
export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost';

const VARIANTS: Record<ButtonVariant, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.primary, fg: '#FFFFFF' },
  secondary: { bg: '#FFFFFF', fg: colors.primary, border: colors.primary },
  success: { bg: colors.success, fg: '#FFFFFF' },
  danger: { bg: colors.dangerLight, fg: colors.danger },
  ghost: { bg: 'transparent', fg: colors.primary },
};

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  height?: number;
  accessibilityLabel?: string;
}

export const Button: React.FC<ButtonProps> = ({
  label, onPress, variant = 'primary', icon, disabled, loading, style, height = BUTTON_HEIGHT, accessibilityLabel,
}) => {
  const v = VARIANTS[variant];
  const off = disabled || loading;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={off}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!off }}
      style={[
        ui.button,
        { height, backgroundColor: off ? colors.sandDeep : v.bg },
        v.border && !off ? { borderWidth: 1.5, borderColor: v.border } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' || variant === 'ghost' ? colors.primary : '#FFFFFF'} />
      ) : (
        <>
          {icon && <Icon name={icon} size={19} color={off ? colors.mutedLight : v.fg} strokeWidth={2.2} />}
          <Text style={[ui.buttonText, { color: off ? colors.mutedLight : v.fg }]} numberOfLines={1}>{label}</Text>
        </>
      )}
    </TouchableOpacity>
  );
};

// ── Bouton icône seule ──
export const IconButton: React.FC<{
  icon: IconName; onPress?: () => void; label: string; dark?: boolean; size?: number; style?: StyleProp<ViewStyle>;
}> = ({ icon, onPress, label, dark, size = BUTTON_HEIGHT, style }) => (
  <TouchableOpacity
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={label}
    activeOpacity={0.7}
    style={[ui.iconButton, { width: size, height: size, backgroundColor: dark ? 'rgba(255,255,255,0.12)' : colors.sandDeep }, style]}
  >
    <Icon name={icon} size={22} color={dark ? '#FFFFFF' : colors.ink} />
  </TouchableOpacity>
);

// ── Pastille d'état ──
export type PillTone = 'success' | 'info' | 'warning' | 'neutral' | 'danger' | 'solidSuccess' | 'addition';

const TONES: Record<PillTone, { bg: string; fg: string; dot?: string }> = {
  success: { bg: colors.successLight, fg: colors.successText, dot: colors.success },
  info: { bg: colors.primaryLight, fg: colors.primary, dot: colors.primary },
  warning: { bg: colors.warningLight, fg: colors.warningText, dot: colors.warning },
  neutral: { bg: colors.sandDeep, fg: colors.muted, dot: colors.mutedLight },
  danger: { bg: colors.dangerLight, fg: colors.danger, dot: colors.danger },
  solidSuccess: { bg: colors.success, fg: '#FFFFFF' },
  addition: { bg: colors.warning, fg: '#FFFFFF' },
};

export const Pill: React.FC<{ label: string; tone?: PillTone; icon?: IconName; style?: StyleProp<ViewStyle> }> = ({
  label, tone = 'neutral', icon, style,
}) => {
  const t = TONES[tone];
  const square = tone === 'addition';
  return (
    <View style={[ui.pill, { backgroundColor: t.bg }, square && ui.pillSquare, style]}>
      {icon ? <Icon name={icon} size={13} color={t.fg} strokeWidth={2.4} /> : t.dot ? <View style={[ui.dot, { backgroundColor: t.dot }]} /> : null}
      <Text style={[ui.pillText, { color: t.fg }, square && ui.pillTextSquare]}>{label}</Text>
    </View>
  );
};

// ── Carte ──
export const Card: React.FC<{ children: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({ children, style }) => (
  <View style={[ui.card, style]}>{children}</View>
);

// ── Titre de section (petites majuscules) ──
export const SectionLabel: React.FC<{ children: React.ReactNode; style?: StyleProp<TextStyle> }> = ({ children, style }) => (
  <Text style={[ui.sectionLabel, style]}>{children}</Text>
);

// ── En-tête des écrans secondaires : retour + titre (+ action à droite) ──
export const ScreenHeader: React.FC<{
  title: string; subtitle?: string; onBack: () => void; right?: React.ReactNode;
}> = ({ title, subtitle, onBack, right }) => (
  <>
    <View style={ui.header}>
      <IconButton icon="back" label="Retour" onPress={onBack} dark size={44} />
      <View style={{ flex: 1 }}>
        <Text style={ui.headerTitle} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={ui.headerSubtitle} numberOfLines={1}>{subtitle}</Text>}
      </View>
      {right}
    </View>
    <View style={ui.headerLine} />
  </>
);

// ── Écran : fond crème, zone de l'encoche en bleu marine (prolonge l'en-tête) ──
export const Screen: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const insets = useSafeAreaInsets();
  return (
    <View style={[ui.screen, { paddingBottom: insets.bottom }]}>
      <View style={{ height: insets.top, backgroundColor: colors.ink }} />
      {children}
    </View>
  );
};

const ui = StyleSheet.create({
  button: {
    borderRadius: radius.md,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonText: { fontFamily: fonts.semibold, fontSize: 16 },
  iconButton: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
  },
  pillSquare: { height: 22, paddingHorizontal: 8, borderRadius: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pillText: { fontFamily: fonts.semibold, fontSize: 12 },
  pillTextSquare: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionLabel: {
    fontFamily: fonts.semibold, fontSize: 12, color: colors.muted, letterSpacing: 1.5, textTransform: 'uppercase',
  },
  header: {
    backgroundColor: colors.ink,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerTitle: { fontFamily: fonts.title, fontSize: 26, color: '#FFFFFF' },
  headerSubtitle: { fontFamily: fonts.body, fontSize: 13, color: 'rgba(255,255,255,0.75)', marginTop: 1 },
  headerLine: { height: 4, backgroundColor: colors.tile },
  screen: { flex: 1, backgroundColor: colors.sand },
});
