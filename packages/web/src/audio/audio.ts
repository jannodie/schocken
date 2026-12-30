/** Tonausgabe: Lautstärken, Musik im Hintergrund und Effekte auf Zuruf. */
import { useEffect, useSyncExternalStore } from 'react';
import { BAR, playBar } from './music.ts';
import { LOUD, SOUNDS, type SoundName } from './sounds.ts';

export interface Volume { readonly music: number; readonly effects: number; readonly muted: boolean }
export const VOLUME_MAX = 10;
const STORE = 'schocken.sound';
const DEFAULT: Volume = { music: 4, effects: 7, muted: false };

export function parseVolume(text: string | null): Volume {
  try {
    const saved = JSON.parse(text ?? 'null') as Partial<Volume> | null;
    const level = (value: unknown, fallback: number) => (typeof value === 'number' && value >= 0 && value <= VOLUME_MAX ? Math.round(value) : fallback);
    return { music: level(saved?.music, DEFAULT.music), effects: level(saved?.effects, DEFAULT.effects), muted: saved?.muted === true };
  } catch {
    return DEFAULT;
  }
}

let volume = (() => { try { return parseVolume(localStorage.getItem(STORE)); } catch { return DEFAULT; } })();
const listeners = new Set<() => void>();
export const useVolume = () => useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => volume, () => volume);

export function setVolume(change: Partial<Volume>) {
  volume = { ...volume, ...change };
  try { localStorage.setItem(STORE, JSON.stringify(volume)); } catch { /* Ohne Speicher gilt es bis zum Neuladen. */ }
  listeners.forEach((listener) => listener());
  refresh();
}

interface Desk { ctx: AudioContext; music: GainNode; duck: GainNode; effects: GainNode }
let desk: Desk | null = null;
/** Unser Ohr hört in Verhältnissen, deshalb steigt die Stärke quadratisch. */
const loudness = (level: number) => (level / VOLUME_MAX) ** 2;

function open(): Desk | null {
  if (desk || typeof AudioContext === 'undefined') return desk;
  // Auf dem iPhone läuft so die Musik des Spielers weiter, und der Stummschalter gilt.
  const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
  if (audioSession) audioSession.type = 'ambient';
  const ctx = new AudioContext();
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -10; limit.ratio.value = 8; limit.attack.value = 0.002; limit.release.value = 0.12;
  limit.connect(ctx.destination);
  const [music, duck, effects] = [ctx.createGain(), ctx.createGain(), ctx.createGain()];
  music.gain.value = effects.gain.value = 0;
  music.connect(duck).connect(limit); effects.connect(limit);
  return (desk = { ctx, music, duck, effects });
}

let hushed = false;
/** Im Kneipenmodus schweigt die Musik: Dort sitzt man ja schon in einer Kneipe. Effekte bleiben. */
export function useNoMusic() {
  useEffect(() => {
    hushed = true; refresh();
    return () => { hushed = false; refresh(); };
  }, []);
}

let bar = 0;
let nextBar = 0;
/** Trägt die Musik immer ein kleines Stück im Voraus ein. */
function schedule() {
  if (!desk || desk.ctx.state !== 'running' || volume.muted || volume.music === 0 || hushed) return;
  const { ctx, music } = desk;
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.15;
  while (nextBar < ctx.currentTime + 1.2) { playBar({ ctx, to: music }, nextBar, bar++); nextBar += BAR; }
}

/** Gleicht Lautstärke und Zustand an: Stumm oder im Hintergrund ruht alles. */
function refresh() {
  if (!desk) return;
  const { ctx, music, effects } = desk;
  music.gain.setTargetAtTime(volume.muted ? 0 : hushed ? 0 : loudness(volume.music) * 2.6, ctx.currentTime, 0.05);
  effects.gain.setTargetAtTime(volume.muted ? 0 : loudness(volume.effects) * 1.6, ctx.currentTime, 0.02);
  const quiet = document.hidden || volume.muted;
  if (quiet && ctx.state === 'running') void ctx.suspend();
  else if (!quiet && ctx.state !== 'running') void ctx.resume().then(schedule, () => { /* Der nächste Tipp versucht es wieder. */ });
}

/** Spielt einen Effekt, auf Wunsch `wait` Millisekunden später. Vor dem ersten Tippen bleibt es still. */
export function play(name: SoundName, wait = 0) {
  // Für Tests: So lässt sich prüfen, was wann zu hören wäre.
  window.dispatchEvent(new CustomEvent('schocken:sound', { detail: { name, wait } }));
  if (!desk || volume.muted || volume.effects === 0 || document.hidden) return;
  const { ctx, effects, duck } = desk;
  const t = ctx.currentTime + 0.01 + wait / 1000;
  SOUNDS[name]({ ctx, to: effects }, t);
  const pause = LOUD[name];
  if (pause) {
    duck.gain.setTargetAtTime(0.3, t, 0.04);
    duck.gain.setTargetAtTime(1, t + pause, 0.35);
  }
}

/** Einmal beim Start. Browser erlauben Ton erst, wenn man getippt hat. */
export function startAudio() {
  const wake = () => { if (!desk || desk.ctx.state !== 'running') { open(); refresh(); } };
  for (const type of ['pointerup', 'click', 'keydown'] as const) window.addEventListener(type, wake, { capture: true });
  document.addEventListener('visibilitychange', refresh);
  // Jeder Knopf klickt. Würfel klingen selbst.
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target.closest('button, .check') : null;
    if (target && !target.matches('.die-slot') && !(event.target instanceof HTMLInputElement && event.detail === 0)) play('tap');
  }, { capture: true });
  setInterval(schedule, 200);
}
