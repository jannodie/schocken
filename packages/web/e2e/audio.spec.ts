import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** Rechnet Klänge in der Seite aus und misst sie, ohne sie abzuspielen. */
const measure = (page: Page) => page.evaluate(async () => {
  const load = (path: string) => import(/* @vite-ignore */ path);
  const { SOUNDS } = await load('/src/audio/sounds.ts');
  const { playBar, BAR } = await load('/src/audio/music.ts');
  const render = async (seconds: number, draw: (out: { ctx: OfflineAudioContext; to: AudioNode }) => void) => {
    const ctx = new OfflineAudioContext(1, Math.ceil(seconds * 44100), 44100);
    draw({ ctx, to: ctx.destination });
    const data = (await ctx.startRendering()).getChannelData(0);
    let peak = 0, sum = 0, last = 0;
    data.forEach((v, i) => { const a = Math.abs(v); peak = Math.max(peak, a); sum += v * v; if (a > 0.003) last = i; });
    return { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / Math.max(1, last)).toFixed(3), length: +(last / 44100).toFixed(2) };
  };
  const sounds: Record<string, { peak: number; rms: number; length: number }> = {};
  for (const [name, draw] of Object.entries(SOUNDS)) sounds[name] = await render(3, (out) => (draw as (o: unknown, t: number) => void)(out, 0.01));
  const music = await Promise.all([0, 32, 64].map((from) => render(8 * BAR + 0.5, (out) => { for (let i = 0; i < 8; i++) playBar(out, i * BAR, from + i); })));
  return { sounds, music };
});

test('jeder Klang ist hörbar, kurz und übersteuert nicht', async ({ page }) => {
  await page.goto('/');
  const { sounds, music } = await measure(page);
  for (const [name, { peak, length }] of Object.entries(sounds)) {
    expect.soft(peak, name).toBeGreaterThan(0.04);
    expect.soft(peak, name).toBeLessThan(1);
    expect.soft(length, name).toBeLessThan(2.6);
  }
  for (const { peak, rms } of music) {
    expect.soft(peak).toBeLessThan(1);
    expect.soft(rms).toBeGreaterThan(0.02);
  }
});

test('Ton lässt sich im Startmenü abschalten und im Menü regeln, und das bleibt gespeichert', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Stumm').click();
  await expect(button(page, 'Stumm')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(button(page, 'Stumm')).toHaveAttribute('aria-pressed', 'true');

  await button(page, 'Hände').click();
  await button(page, 'Zurück zum Menü').click();
  const dialog = page.getByRole('dialog');
  const music = dialog.getByRole('slider', { name: 'Musik' });
  await expect(music).toHaveAttribute('aria-valuetext', '40 Prozent');
  // Wer regelt, will hören: Stumm geht dabei aus.
  await music.press('ArrowRight');
  await expect(dialog.getByRole('button', { name: 'Stumm' })).toHaveAttribute('aria-pressed', 'false');
  await dialog.getByRole('slider', { name: 'Effekte' }).press('Home');
  await expect(dialog.getByRole('slider', { name: 'Effekte' })).toHaveAttribute('aria-valuetext', 'aus');
  await page.reload();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('schocken.sound')!))).toEqual({ music: 5, effects: 0, muted: false });
});

test('am Tisch klingt jeder Wurf einmal und nach dem Neuladen nichts nach', async ({ page }) => {
  await page.addInitScript(() => {
    const heard: string[] = [];
    Object.assign(window, { heard });
    window.addEventListener('schocken:sound', (e) => heard.push((e as CustomEvent<{ name: string }>).detail.name));
  });
  const heard = () => page.evaluate(() => (window as unknown as { heard: string[] }).heard.splice(0));
  await page.goto('/');
  await button(page, 'Lokal').click();
  await button(page, 'Spieler 3 entfernen').click();
  for (const [i, name] of ['Anna', 'Ben'].entries()) await page.getByLabel(`Name von Spieler ${i + 1}`, { exact: true }).fill(name);
  await button(page, 'Um den Beginn würfeln').click();
  await page.waitForTimeout(360);
  await button(page, '1. Halbzeit starten').click();
  await page.waitForTimeout(360);
  await heard();
  await button(page, 'Alle würfeln').click();
  await expect(page.locator('.die-slot')).toHaveCount(3);
  const first = await heard();
  expect(first.filter((n) => n === 'shake')).toHaveLength(1);
  expect(first.filter((n) => n === 'die')).toHaveLength(3);
  await page.locator('.die-slot').first().click();
  expect(await heard()).toEqual(['pick']);
  await page.reload();
  await button(page, 'Weiterspielen').click();
  await expect(page.locator('.die-slot')).toHaveCount(3);
  expect(await heard()).toEqual(['tap']);
});

test('nach dem ersten Tippen läuft Musik, stumm ist es still, im Kneipenmodus schweigt sie', async ({ page }) => {
  // Hört am Ausgang der Seite mit.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
    AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
      if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        const ear = this.context.createAnalyser();
        ear.fftSize = 32768;
        connect.call(this, ear);
        Object.assign(window, { ear });
      }
      return connect.call(this, to);
    } as typeof connect as typeof AudioNode.prototype.connect;
  });
  const level = () => page.evaluate(() => {
    const { ear } = window as unknown as { ear?: AnalyserNode };
    if (!ear || ear.context.state !== 'running') return 0;
    const data = new Float32Array(ear.fftSize);
    ear.getFloatTimeDomainData(data);
    return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
  });
  await page.goto('/');
  expect(await level()).toBe(0);
  await button(page, 'Shop').click();
  await expect.poll(level, { timeout: 5000 }).toBeGreaterThan(0.005);
  await button(page, 'Zurück').click();
  await button(page, 'Stumm').click();
  await expect.poll(level).toBe(0);
  await button(page, 'Stumm').click();
  await expect.poll(level, { timeout: 5000 }).toBeGreaterThan(0.005);

  await button(page, 'Kneipe').click();
  for (const [i, name] of ['Anna', 'Ben', 'Cem'].entries()) await page.getByLabel(`Name von Spieler ${i + 1}`, { exact: true }).fill(name);
  await page.locator('.actions button.primary').click();
  await expect(page.locator('.board')).toBeVisible();
  await expect.poll(level, { timeout: 5000 }).toBeLessThan(0.0005);
});
