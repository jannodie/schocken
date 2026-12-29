import type { PRESETS } from '@schocken/engine';

/** Ruft eine der `srv_`-Funktionen der Datenbank auf. */
export type Call = (fn: string, args: Record<string, unknown>) => Promise<unknown>;

export interface Lobby {
  readonly host: string;
  readonly preset: keyof typeof PRESETS;
  readonly members: readonly { readonly id: string; readonly name: string }[];
}

/** Fehler, dessen Text der Spieler sehen darf. */
export class RequestError extends Error {
  override name = 'RequestError';
}

export const text = (value: unknown, max: number, what: string): string => {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean || clean.length > max) throw new RequestError(`${what} braucht 1 bis ${max} Zeichen.`);
  return clean;
};
export const uuid = (value: unknown): string => {
  if (typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) return value;
  throw new RequestError('Ungültige Anfrage.');
};
