import { expect, test, type Browser, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** Ein eigenes Gerät: eigener Speicher, eigener Login. */
async function device(browser: Browser, viewport = { width: 375, height: 812 }) {
  const page = await (await browser.newContext({ viewport })).newPage();
  page.setDefaultTimeout(5_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return { page, errors };
}

async function signIn(page: Page, name: string) {
  await page.getByLabel('E-Mail').fill(`${name.replaceAll(' ', '')}-${test.info().workerIndex}-${test.info().testId}@example.test`);
  await button(page, 'Code schicken').click();
  await page.getByLabel('Dein Name').fill(name);
  await button(page, 'Weiter').click();
}

/** Anna leitet den Raum, Ben kommt über den Einladungslink. */
async function twoPlayers(browser: Browser) {
  const anna = await device(browser);
  const ben = await device(browser);
  await anna.page.goto('/');
  await button(anna.page, 'Online').click();
  await signIn(anna.page, 'Anna');
  await anna.page.getByLabel('Neuer Raum').fill('Stammtisch');
  await button(anna.page, 'Erstellen').click();
  await expect(anna.page.getByRole('heading', { name: 'Stammtisch' })).toBeVisible();
  await expect(button(anna.page, 'Zum Spielen fehlt noch jemand')).toBeDisabled();
  const code = (await anna.page.getByText(/^Code /).textContent())!.replace('Code ', '');
  await ben.page.goto(`/?raum=${code}`);
  await signIn(ben.page, 'Ben');
  await expect(ben.page.getByText('Anna startet die Partie.')).toBeVisible();
  await expect(anna.page.getByText('2 von 10')).toBeVisible();
  return { anna, ben, code };
}

async function begin(pages: Page[]) {
  await button(pages[0]!, 'Partie starten').click();
  for (const page of pages) await button(page, '1. Halbzeit starten').click();
}

const actionButtons = (page: Page) => page.locator('.actions:not([aria-busy=true]) button:enabled');
const ORDER = ['Zurück in den Raum', 'Nächste Runde', '2. Halbzeit starten', 'Finale starten', 'Alle würfeln', 'deckt auf', 'zeigt die Hand', 'Würfel würfeln', 'Sechsen umdrehen'];

test('zwei Accounts auf zwei Geräten spielen eine komplette Partie', async ({ browser }) => {
  test.setTimeout(150_000);
  const { anna, ben } = await twoPlayers(browser);
  const pages = [anna.page, ben.page];
  // Die Pausen am Tisch laufen schneller, damit der Test nicht Minuten dauert.
  for (const page of pages) {
    await page.evaluate(() => {
      const timeout = window.setTimeout.bind(window);
      window.setTimeout = ((fn: () => void, ms = 0) => timeout(fn, ms < 5000 ? ms / 100 : ms)) as typeof window.setTimeout;
    });
  }
  await begin(pages);
  const back = [false, false];
  let bothActed = 0;
  const end = Date.now() + 130_000;
  while (!back.every(Boolean) && Date.now() < end) {
    let acting = 0;
    for (const [i, page] of pages.entries()) {
      if (back[i]) continue;
      const labels = await actionButtons(page).allTextContents();
      const pick = ORDER.find((o) => labels.some((l) => l.includes(o)));
      if (labels.some((l) => l.includes('Stehen lassen'))) acting++;
      if (!pick) continue;
      await actionButtons(page).filter({ hasText: pick }).first().click({ timeout: 1000 }).catch(() => {});
      if (pick === 'Zurück in den Raum') back[i] = true;
    }
    // Nie haben beide gleichzeitig Knöpfe zum Würfeln.
    if (acting > 1) bothActed++;
    await anna.page.waitForTimeout(20);
  }
  expect(back).toEqual([true, true]);
  expect(bothActed).toBe(0);
  for (const page of pages) {
    const rows = page.locator('.standings tbody tr');
    await expect(rows).toHaveCount(2);
    expect((await rows.allTextContents()).sort().map((r) => r.replace(/^(Anna|Ben)/, '')).sort()).toEqual(['10', '11']);
  }
  await expect(button(anna.page, 'Partie starten')).toBeEnabled();
  expect([...anna.errors, ...ben.errors]).toEqual([]);
});

test('wer nicht dran ist, schaut zu, und nach dem Neuladen geht es weiter', async ({ browser }) => {
  const { anna, ben } = await twoPlayers(browser);
  await begin([anna.page, ben.page]);
  await expect(anna.page.getByText(/beginnt die Runde/)).toBeVisible();
  const starts = await button(anna.page, 'Alle würfeln').isVisible();
  const [active, watching] = starts ? [anna.page, ben.page] : [ben.page, anna.page];
  await expect(watching.getByText(`${starts ? 'Anna' : 'Ben'} ist am Zug`)).toBeVisible();
  await expect(watching.locator('.actions button')).toHaveCount(0);
  await button(active, 'Alle würfeln').click();
  await expect(active.getByText('1. von 3 Würfen')).toBeVisible();
  await expect(watching.getByText('1. von 3 Würfen')).toBeVisible();
  const dice = (page: Page) => page.locator('.stage .die-slot svg').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  expect(await dice(watching)).toEqual(await dice(active));
  await expect(watching.locator('.stage .die-slot button, .stage button.die-slot')).toHaveCount(0);

  await active.reload();
  await button(active, 'Online').click();
  await button(active, /Stammtisch/).click();
  await expect(active.getByText('1. von 3 Würfen')).toBeVisible();
  await expect(button(active, '3 Würfel würfeln')).toBeVisible();
  await active.screenshot({ path: 'test-results/online-am-zug.png' });
  await watching.screenshot({ path: 'test-results/online-zuschauen.png' });
  await button(watching, 'Menü').click();
  await button(watching, 'Tisch verlassen').click();
  await button(watching, 'Ja, verlassen').click();
  await expect(watching.getByText('Partie läuft')).toBeVisible();
});

test('Online-Bildschirme passen auf ein schmales Handy, falsche Codes werden erklärt', async ({ browser }) => {
  const { page, errors } = await device(browser, { width: 320, height: 568 });
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.goto('/?raum=FALSCH22');
  await expect(page).toHaveURL(/\/$/);
  await fits();
  await page.screenshot({ path: 'test-results/online-login.png' });
  await signIn(page, 'Maximilianus W12');
  await expect(page.getByRole('alert')).toHaveText('Diesen Raum gibt es nicht.');
  await fits();
  await page.getByLabel('Neuer Raum').fill('Stammtisch der Superlativee 30');
  await button(page, 'Erstellen').click();
  await expect(page.getByText('1 von 10')).toBeVisible();
  await fits();
  await page.screenshot({ path: 'test-results/online-raum.png', fullPage: true });
  await button(page, 'Raum verlassen').click();
  await expect(page.getByRole('heading', { name: 'Deine Räume' })).toBeVisible();
  await page.screenshot({ path: 'test-results/online-raeume.png' });
  await expect(page.locator('.room-list')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('verschwindet jemand, spielt der Server nach 30 Sekunden für ihn weiter', async ({ browser }) => {
  test.setTimeout(100_000);
  const { anna, ben } = await twoPlayers(browser);
  await begin([anna.page, ben.page]);
  // Bis Ben dran ist, spielt Anna normal.
  if (await button(anna.page, 'Alle würfeln').isVisible()) {
    await button(anna.page, 'Alle würfeln').click();
    await button(anna.page, 'Stehen lassen').click();
  }
  await expect(anna.page.getByText('Ben ist am Zug')).toBeVisible();
  await ben.page.context().close();
  await expect(actionButtons(anna.page).first()).toBeVisible({ timeout: 70_000 });
  expect(anna.errors).toEqual([]);
});

test('Anmelden mit dem Code aus der Mail, ein falscher Code wird abgelehnt', async ({ browser }) => {
  const { page } = await device(browser);
  await page.goto('/');
  await button(page, 'Online').click();
  await page.getByLabel('E-Mail').fill(`code+${test.info().workerIndex}-${test.info().testId}@example.test`);
  await button(page, 'Code schicken').click();
  await expect(button(page, 'Anmelden')).toBeDisabled();
  await page.getByLabel('Code').fill('999 999');
  await button(page, 'Anmelden').click();
  await expect(page.getByRole('alert')).toHaveText('Der Code stimmt nicht oder ist abgelaufen.');
  await page.getByLabel('Code').fill('123456');
  await button(page, 'Anmelden').click();
  await expect(page.getByLabel('Dein Name')).toBeVisible();
});
