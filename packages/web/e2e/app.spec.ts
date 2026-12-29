import { expect, test, type Page } from '@playwright/test';
import { APP_PORT } from '../playwright.config.ts';

test.use({ baseURL: `http://localhost:${APP_PORT}` });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

test('startet ohne Internet und spielt weiter', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.goto('/?raum=ABC');
  await button(page, /^Lokal/).click();
  for (const [i, name] of ['Anna', 'Ben', 'Cem'].entries()) await page.getByLabel(`Name von Spieler ${i + 1}`).fill(name);
  await button(page, 'Um den Beginn würfeln').click();
    await page.waitForTimeout(360); // Schutz vor Doppeltippen
  await button(page, '1. Halbzeit starten').click();
  await page.reload();
  await button(page, 'Weiterspielen').click();
  await expect(button(page, 'Alle würfeln')).toBeVisible();
  expect(await page.evaluate(() => document.fonts.load("20px 'Jersey 15'").then((f) => f.length))).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('ist als App installierbar', async ({ page, request }) => {
  await page.goto('/');
  const manifest = await (await request.get((await page.locator('link[rel=manifest]').getAttribute('href'))!)).json();
  expect(manifest).toMatchObject({ name: 'Schocken', display: 'standalone', start_url: '/' });
  const icons = [...manifest.icons.map((i: { src: string }) => i.src), await page.locator('link[rel=apple-touch-icon]').getAttribute('href')];
  for (const src of icons) expect((await request.get(src)).headers()['content-type']).toBe('image/png');
});

for (const [width, height, insets] of [
  [393, 852, { top: 59, bottom: 34, left: 0, right: 0 }],
  [852, 393, { top: 0, bottom: 21, left: 59, right: 59 }],
] as const) {
  test(`hält auf ${width}x${height} Abstand zu Uhr und Kamera`, async ({ page, context }) => {
    await page.setViewportSize({ width, height });
    await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets });
    const inside = async () => {
      expect(await page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth])).toEqual([0, 0]);
      for (const target of await page.locator('button:visible, h1:visible').all()) {
        const box = (await target.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(insets.top);
        expect(box.x).toBeGreaterThanOrEqual(insets.left);
        expect(box.x + box.width).toBeLessThanOrEqual(width - insets.right);
        expect(box.y + box.height).toBeLessThanOrEqual(height - insets.bottom);
      }
    };
    await page.goto('/');
    await inside();
    // Die Kneipe selbst füllt den ganzen Bildschirm.
    expect(await page.locator('.home').boundingBox()).toEqual({ x: 0, y: 0, width, height });
    await page.screenshot({ path: test.info().outputPath('home.png') });
    await button(page, /^Lokal/).click();
    for (const [i, name] of ['Anna', 'Ben', 'Cem'].entries()) await page.getByLabel(`Name von Spieler ${i + 1}`).fill(name);
    await button(page, 'Um den Beginn würfeln').click();
    await page.waitForTimeout(360); // Schutz vor Doppeltippen
    await button(page, '1. Halbzeit starten').click();
    await page.waitForTimeout(360);
    await button(page, 'Alle würfeln').click();
    await expect(button(page, /^Stehen lassen/)).toBeVisible();
    await page.waitForTimeout(700);
    await page.screenshot({ path: test.info().outputPath('tisch.png') });
    await inside();
  });
}
