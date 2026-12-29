import type { PlayerId } from '@schocken/engine';
import { useSyncExternalStore } from 'react';
import type { Session } from './session.ts';

/**
 * Münzen und Würfel-Skins dieses Geräts. Reine Kosmetik: Nichts hiervon erreicht
 * die Engine oder den Server.
 */
export const REWARDS = {
  /** Beide Halbzeiten überstanden, im Finale gerettet, Spiel verloren. */
  online: { safe: 40, final: 20, lost: 10 },
  computer: { safe: 20, final: 10, lost: 5 },
  /** Mehrere Menschen an einem Gerät teilen sich einen Münzstand. */
  shared: 25,
} as const;

export const SKINS = [
  { id: 'elfenbein', name: 'Elfenbein', price: 0 },
  { id: 'kohle', name: 'Kohle', price: 60 },
  { id: 'jade', name: 'Jade', price: 60 },
  { id: 'rubin', name: 'Rubin', price: 120 },
  { id: 'tresen', name: 'Tresen', price: 120 },
  { id: 'neon', name: 'Neon', price: 250 },
  { id: 'gold', name: 'Gold', price: 500 },
] as const;
export type SkinId = (typeof SKINS)[number]['id'];
const isSkin = (id: unknown): id is SkinId => SKINS.some((s) => s.id === id);

export interface Wallet {
  readonly coins: number;
  readonly owned: readonly SkinId[];
  readonly skin: SkinId;
  /** Zuletzt bezahlte Partien, damit Neuladen nicht doppelt zahlt. */
  readonly paid: readonly string[];
}
export const EMPTY: Wallet = { coins: 0, owned: ['elfenbein'], skin: 'elfenbein', paid: [] };

export interface Reward { readonly coins: number; readonly reason: string }

/** Münzen für eine beendete Partie. `viewer` ist online der eigene Platz. */
export function rewardFor({ game, bots }: Session, viewer?: PlayerId): Reward | null {
  if (game.loser === null) return null;
  const humans = game.players.filter((id) => !(id in bots));
  if (viewer === undefined && humans.length > 1) return { coins: REWARDS.shared, reason: 'für eine gemeinsame Partie' };
  const me = viewer ?? humans[0];
  if (me === undefined || !game.players.includes(me)) return null;
  const table = viewer === undefined ? REWARDS.computer : REWARDS.online;
  if (game.loser === me) return { coins: table.lost, reason: 'fürs Mitspielen' };
  return game.finished.some((half) => half.loser === me)
    ? { coins: table.final, reason: 'fürs gewonnene Finale' }
    : { coins: table.safe, reason: 'ohne verlorene Halbzeit' };
}

/** Kennung einer lokalen Partie, die ein Neuladen übersteht. */
export const gameKey = ({ game }: Session) =>
  JSON.stringify([game.opening, game.finished.map((h) => h.results.length)]);

export function earn(wallet: Wallet, key: string, coins: number): Wallet {
  return wallet.paid.includes(key) ? wallet
    : { ...wallet, coins: wallet.coins + coins, paid: [...wallet.paid.slice(-9), key] };
}

/** Kauft den Skin, falls nötig und bezahlbar, und legt ihn an. */
export function wear(wallet: Wallet, id: SkinId): Wallet {
  if (wallet.owned.includes(id)) return { ...wallet, skin: id };
  const { price } = SKINS.find((s) => s.id === id)!;
  return wallet.coins < price ? wallet
    : { ...wallet, coins: wallet.coins - price, owned: [...wallet.owned, id], skin: id };
}

/** Liest einen gespeicherten Stand und verwirft alles Unbrauchbare. */
export function parseWallet(json: string | null): Wallet {
  try {
    const raw = JSON.parse(json ?? '{}') as Partial<Record<keyof Wallet, unknown>>;
    const list = (value: unknown) => (Array.isArray(value) ? value : []);
    const owned = [...new Set<SkinId>(['elfenbein', ...list(raw.owned).filter(isSkin)])];
    return {
      coins: Number.isSafeInteger(raw.coins) && (raw.coins as number) >= 0 ? (raw.coins as number) : 0,
      owned,
      skin: isSkin(raw.skin) && owned.includes(raw.skin) ? raw.skin : 'elfenbein',
      paid: list(raw.paid).filter((k) => typeof k === 'string'),
    };
  } catch {
    return EMPTY;
  }
}

const KEY = 'schocken.wallet.v1';
let current = typeof localStorage === 'undefined' ? EMPTY : parseWallet(localStorage.getItem(KEY));
const listeners = new Set<() => void>();

export function changeWallet(step: (wallet: Wallet) => Wallet) {
  const next = step(current);
  if (next === current) return;
  current = next;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* Ohne Speicher gilt der Stand bis zum Schließen. */ }
  listeners.forEach((tell) => tell());
}

export const useWallet = () => useSyncExternalStore(
  (tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => current, () => current,
);
