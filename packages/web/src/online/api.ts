import type { Pub, Session } from '../session.ts';
import type { PresetId } from '../Setup.tsx';

export type Login = 'google' | 'apple' | 'email';

export interface RoomInfo { id: string; name: string; members: number; running: boolean }

interface GameInfo { id: string; version: number; status: 'running' | 'finished' }
/** Online gewürfelt. */
export interface OnlineGame extends GameInfo { kind: 'dice'; view: Session }
/** Kneipe: echte Würfel, geteilt wird nur der Stand. */
export interface PubGame extends GameInfo { kind: 'pub'; view: Pub }

export interface Room {
  id: string; name: string; code: string; host: string | null; preset: PresetId;
  members: { id: string; name: string }[];
  game: OnlineGame | PubGame | null;
  table: { id: string; name: string; played: number; lost: number }[];
}

/** Verbindung zum Server. Die Oberfläche kennt nur das hier, nicht Supabase. */
export interface OnlineApi {
  readonly logins: readonly Login[];
  /** Meldet sofort und bei jeder Änderung, wer angemeldet ist. */
  onUser(listener: (user: string | null) => void): () => void;
  /** Google und Apple leiten weiter, bei E-Mail kommt eine Mail mit Link und Code. */
  signIn(login: Login, email?: string): Promise<void>;
  /** Code aus der Mail. Auf dem iPhone öffnet der Link Safari statt der App, der Code geht überall. */
  enterCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  /** Liest Daten mit den Rechten des Spielers. */
  read<T>(fn: string, args?: Record<string, unknown>): Promise<T>;
  /** Schickt eine Anfrage an den Spielserver. */
  play<T>(body: Record<string, unknown>): Promise<T>;
  /** Meldet, dass sich im Raum etwas geändert hat. */
  watch(room: string, onChange: () => void): () => void;
}

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key, VITE_LOGINS: logins, VITE_DEV_ONLINE: dev } = import.meta.env;

/** Ohne Zugangsdaten gibt es keinen Online-Modus, dann fehlt auch der Knopf. */
export const onlineReady = Boolean(dev || (url && key));

let api: Promise<OnlineApi> | undefined;
/** Lädt die Verbindung erst, wenn jemand online spielen will. */
export function connect(): Promise<OnlineApi> {
  return (api ??= import.meta.env.DEV && dev
    ? import('./dev.ts').then((m) => m.createDevApi(dev))
    : import('./supabase.ts').then((m) => m.createSupabaseApi(url!, key!, (logins ?? 'google,email').split(',') as Login[])));
}
