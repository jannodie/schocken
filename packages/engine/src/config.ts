import { RuleError } from './types.ts';

/**
 * Lückenregel: Was gilt, wenn weniger Chips in der Mitte liegen, als die
 * Gewinnerhand wert ist?
 * - middle-only (Option A): Der Verlierer bekommt nur den Rest der Mitte.
 * - fill-up (Option B): Der Gewinner gibt die Differenz dazu.
 */
export type GapRule = 'middle-only' | 'fill-up';

export interface Config {
  readonly chipCount: number;
  /** Merkt sich den Verlierer der 1. Halbzeit; hat keinen Einfluss auf die Chips. */
  readonly halfChip: boolean;
  readonly maxThrows: number;
  /** Der Startspieler darf per Wurfstop alle auf seine Wurfzahl begrenzen. */
  readonly starterLock: boolean;
  readonly allowFlipSixes: boolean;
  readonly gapRule: GapRule;
  /** Chipwerte der Hände. Ein Schock zählt immer seine Zahl. */
  readonly handChips: {
    readonly jule: number;
    readonly general: number;
    readonly strasse: number;
    readonly hausnummer: number;
  };
}

const standard: Config = {
  chipCount: 13,
  halfChip: true,
  maxThrows: 3,
  starterLock: true,
  allowFlipSixes: true,
  gapRule: 'middle-only',
  handChips: { jule: 7, general: 3, strasse: 2, hausnummer: 1 },
};

export const PRESETS = {
  standard,
  auffuellen: { ...standard, gapRule: 'fill-up' },
} as const satisfies Record<string, Config>;

/** Ergänzt Abweichungen um die Standardwerte und prüft das Ergebnis. */
export function createConfig(overrides: Partial<Config> = {}): Config {
  const config: Config = { ...standard, ...overrides };
  const counts = [config.chipCount, config.maxThrows, ...Object.values(config.handChips)];
  // 0 Chips für eine Hand wären nicht erlaubt: Die Halbzeit könnte sonst hängen bleiben.
  if (!counts.every((n) => Number.isInteger(n) && n >= 1)) {
    throw new RuleError('Chips, Würfe und Chipwerte müssen ganze Zahlen ab 1 sein.');
  }
  return config;
}
