// Petits contrôles des données reçues

export const MENU_CATEGORIES = ['autres', 'plats', 'desserts', 'boissons'];

// Identifiant numérique positif (dans l'URL ou le corps), sinon null
export const parseId = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 && n < 2147483647 ? n : null;
};

// Prix en euros : nombre entre 0 et 10 000, arrondi au centime
export const parsePrice = (value: unknown): number | null => {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value.replace(',', '.')) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 10000 ? Math.round(n * 100) / 100 : null;
};

// Texte non vide après nettoyage, limité en longueur
export const parseText = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  return t.length > 0 && t.length <= max ? t : null;
};
