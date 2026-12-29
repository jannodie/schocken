/** Einstellungen dieses Geräts. */
export const SIZES = ['Klein', 'Mittel', 'Groß'] as const;
const KEYS = ['s', 'm', 'l'] as const;
const STORE = 'schocken.size';

export function loadSize(): number {
  try {
    const at = KEYS.indexOf(localStorage.getItem(STORE) as (typeof KEYS)[number]);
    return at < 0 ? 1 : at;
  } catch {
    return 1;
  }
}

/** Setzt die Größe sofort und merkt sie sich. Die Maße stehen in styles.css (--k). */
export function applySize(size: number) {
  const key = KEYS[size] ?? 'm';
  document.documentElement.dataset.size = key;
  try {
    localStorage.setItem(STORE, key);
  } catch { /* Ohne Speicher gilt sie bis zum Neuladen. */ }
}
