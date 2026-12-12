/** Minuscules sans accents, pour comparer des mots-clés de façon tolérante. */
export const normalizeText = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export const mean = (values: number[]): number =>
  values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

/** Arrondi à 4 décimales, pour des scores stables et lisibles. */
export const round = (value: number): number => Math.round(value * 10_000) / 10_000;
