// Charte Carthage : reprise des boîtes de pâtisserie et du menu
// (carreaux bleus façon Nabeul, bleu marine et cobalt sur fond crème émaillé).
export const colors = {
  ink: '#14285A',          // bleu marine : textes principaux, barre du haut
  primary: '#2F62B0',      // bleu cobalt : boutons, liens, sélection
  primaryLight: '#E6EDF8', // fond bleuté léger
  tile: '#8DB2DE',         // bleu clair des carreaux : pointillés, filets
  sand: '#FBF8F0',         // crème émaillé : fond des écrans
  sandDark: '#D9E2F0',     // bordures, séparateurs
  sandDeep: '#EEF2F9',     // fonds secondaires
  ivory: '#FFFFFF',        // cartes
  muted: '#55648A',        // textes secondaires (bleu-gris)
  mutedLight: '#8A96B4',
  placeholder: '#A3AEC8',
  disabled: '#C5CEE0',
  success: '#2E7D5B',      // vert des touches de céramique
  successLight: '#DDEFE6',
  warning: '#C8962E',      // ocre des carreaux de la boutique
  danger: '#B3362F',
  dangerLight: '#F6DEDB',
  // Nouvelle interface : variantes plus douces pour les pastilles et les bordures
  line: '#E6EBF3',          // bordure des cartes
  successText: '#1F5C42',   // texte sur fond vert clair
  warningLight: '#F7EBD3',
  warningText: '#7A5A14',
};

// Rayons et hauteurs communs à toute l'app
export const radius = { sm: 10, md: 12, lg: 16, pill: 999 };
export const BUTTON_HEIGHT = 48;

// Polices chargées dans App.tsx (mêmes familles que les maquettes)
export const fonts = {
  title: 'CormorantGaramond_700Bold',
  titleItalic: 'CormorantGaramond_600SemiBold_Italic',
  arabic: 'Amiri_700Bold',
  label: 'Inter_600SemiBold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

// Échelle typographique (4 tailles) : titres en Cormorant, tout le reste en Inter
export const type = {
  title: { fontFamily: fonts.title, fontSize: 30, color: colors.ink },
  item: { fontFamily: fonts.semibold, fontSize: 16, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 15, color: colors.ink },
  small: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  label: {
    fontFamily: fonts.semibold, fontSize: 12, color: colors.muted,
    letterSpacing: 1.5, textTransform: 'uppercase' as const,
  },
};
