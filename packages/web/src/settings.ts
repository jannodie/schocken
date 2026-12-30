/** Einstellungen dieses Geräts. */
import { useSyncExternalStore } from 'react';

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

/** HS-Modus: Aus jeder angesagten Hausnummer wird ein Kneipenwort. */
const HS_STORE = 'schocken.hs';
const listeners = new Set<() => void>();
let hs: boolean = (() => {
  try {
    return localStorage.getItem(HS_STORE) === '1';
  } catch {
    return false;
  }
})();

export const hsMode = () => hs;

export function setHsMode(on: boolean) {
  hs = on;
  try {
    localStorage.setItem(HS_STORE, on ? '1' : '0');
  } catch { /* Ohne Speicher gilt es bis zum Neuladen. */ }
  listeners.forEach((listener) => listener());
}

/** Zeichnet neu, sobald der Modus umgeschaltet wird. */
export const useHsMode = () => useSyncExternalStore((listener) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}, hsMode, hsMode);
