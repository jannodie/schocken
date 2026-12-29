import { expect, test, type Browser, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

/** Trägt eine Runde ein, wie es jemand am Tisch tut. */
async function note(page: Page, winner: string, hand: string, loser: string) {
  await button(page, 'Runde eintragen').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('group', { name: 'Wer gewinnt?' }).getByRole('button', { name: winner, exact: true }).click();
  await dialog.getByRole('button', { name: hand, exact: true }).click();
  await dialog.getByRole('group', { name: 'Wer verliert?' }).getByRole('button', { name: loser, exact: true }).click();
  await dialog.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/** Was ein Gerät als Stand zeigt. */
const board = (page: Page) => page.locator('.board li').evaluateAll((rows) => rows.map((r) => `${r.querySelector('.name')!.textContent} ${r.querySelector('.chips')!.textContent}${r.querySelector('.half-chip') ? ' HZ' : ''}`));

test('Kneipe auf einem Gerät: eintragen, neu laden, korrigieren, bis zum Verlierer', async ({ page }) => {
  await page.goto('/');
  await button(page, /^Kneipe/).click();
  for (const [i, name] of ['Anna', 'Ben', 'Cem'].entries()) await page.getByLabel(`Name von Spieler ${i + 1}`).fill(name);
  await page.getByLabel('Wer beginnt?').selectOption('Ben');
  await button(page, 'Los geht’s').click();
  await expect(page.getByText('Ben beginnt.')).toBeVisible();

  await note(page, 'Anna', 'Schock 5', 'Ben');
  expect(await board(page)).toEqual(['In der Mitte 8', 'Anna 0', 'Ben 5', 'Cem 0']);
  await page.reload();
  await expect(button(page, /^Kneipe/)).toContainText('Partie läuft');
  await button(page, /^Kneipe/).click();
  expect(await board(page)).toEqual(['In der Mitte 8', 'Anna 0', 'Ben 5', 'Cem 0']);

  // Es war doch ein General, und verloren hat Cem.
  await page.locator('.log button').first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'General' }).click();
  await dialog.getByRole('group', { name: 'Wer verliert?' }).getByRole('button', { name: 'Cem' }).click();
  await expect(dialog.getByRole('status')).toHaveText('Cem bekommt 3 Chips aus der Mitte.');
  await dialog.getByRole('button', { name: 'Ändern' }).click();
  expect(await board(page)).toEqual(['In der Mitte 10', 'Anna 0', 'Ben 0', 'Cem 3']);

  await note(page, 'Anna', 'Schock aus', 'Ben');
  await expect(page.getByRole('heading', { name: 'Ben verliert die 1. Halbzeit' })).toBeVisible();
  await note(page, 'Ben', 'Schock aus', 'Cem');
  await expect(page.getByRole('heading', { name: 'Finale' })).toBeVisible();
  await expect(page.locator('[data-player=Anna]')).toContainText('in Sicherheit');
  await note(page, 'Ben', 'Jule', 'Cem');

  // Wird die 2. Halbzeit geändert, fällt das Finale weg, und das steht vorher da.
  await page.locator('.log button').nth(1).click();
  await dialog.getByRole('group', { name: 'Wer gewinnt?' }).getByRole('button', { name: 'Anna' }).click();
  await dialog.getByRole('group', { name: 'Wer verliert?' }).getByRole('button', { name: 'Ben' }).click();
  await expect(dialog.getByText('Eine spätere Runde passt dann nicht mehr')).toBeVisible();
  await dialog.getByRole('button', { name: 'Ändern' }).click();
  await expect(page.getByRole('heading', { name: 'Ben verliert das Spiel' })).toBeVisible();
  await button(page, 'Neue Partie').click();
  await expect(page.getByLabel('Name von Spieler 3')).toHaveValue('Cem');
});

test('passt mit zehn langen Namen auf ein schmales Handy und ins Querformat', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await fits(page);
  await button(page, /^Kneipe/).click();
  for (let i = 3; i < 10; i++) await button(page, 'Spieler hinzufügen').click();
  for (let i = 0; i < 10; i++) await page.getByLabel(`Name von Spieler ${i + 1}`, { exact: true }).fill(`Maximilianus WW${i}`);
  await fits(page);
  await button(page, 'Los geht’s').click();
  await note(page, 'Maximilianus WW3', 'Schock 6', 'Maximilianus WW9');
  await fits(page);
  await button(page, 'Runde eintragen').click();
  const dialog = page.getByRole('dialog');
  for (const size of [{ width: 320, height: 568 }, { width: 667, height: 375 }]) {
    await page.setViewportSize(size);
    await expect(dialog.getByRole('button', { name: 'Eintragen' })).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
    await fits(page);
  }
});

async function device(browser: Browser, name: string, path = '/') {
  const page = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
  page.setDefaultTimeout(5_000);
  await page.goto(path);
  if (path === '/') await button(page, /^Online/).click();
  await page.getByLabel('E-Mail').fill(`${name}-${test.info().workerIndex}-${test.info().testId}@example.test`);
  await button(page, 'Code schicken').click();
  await expect(page.getByLabel('Dein Name').or(page.getByRole('heading', { name: 'Deine Räume' }))).toBeVisible();
  if (await page.getByLabel('Dein Name').isVisible()) {
    await page.getByLabel('Dein Name').fill(name);
    await button(page, 'Weiter').click();
  }
  return page;
}

test('vier Geräte zeigen nach jeder Runde denselben Stand, auch nach einem Gerätewechsel', async ({ browser }) => {
  test.setTimeout(90_000);
  let anna = await device(browser, 'Anna');
  await anna.getByLabel('Neuer Raum').fill('Stammtisch');
  await button(anna, 'Erstellen').click();
  const code = (await anna.getByText(/^Code /).textContent())!.replace('Code ', '');
  // Nacheinander, damit die Sitzreihenfolge feststeht.
  const others: Page[] = [];
  for (const name of ['Ben', 'Cem', 'Dana']) others.push(await device(browser, name, `/?raum=${code}`));
  await expect(anna.getByText('4 von 10')).toBeVisible();
  await button(anna, 'QR-Code').click();
  await expect(anna.getByRole('img', { name: 'QR-Code zum Beitreten' })).toBeVisible();
  await button(anna, 'Kneipe: mit echten Würfeln').click();
  await button(anna, '+ Gast ohne Handy').click();
  await anna.getByLabel('Name von Spieler 5').fill('Opa');
  await button(anna, 'Los geht’s').click();

  const same = async () => {
    await expect(anna.locator('.board li').first()).toBeVisible();
    const stand = await board(anna);
    for (const page of others) await expect.poll(() => board(page)).toEqual(stand);
    return stand;
  };
  await same();
  await expect(button(others[0]!, 'Runde eintragen')).toHaveCount(0);
  await expect(others[0]!.locator('.log button')).toHaveCount(0);
  await note(anna, 'Opa', 'Schock 4', 'Ben');
  expect(await same()).toEqual(['In der Mitte 9', 'Anna 0', 'Ben 4', 'Cem 0', 'Dana 0', 'Opa 0']);
  await note(anna, 'Anna', 'Schock aus', 'Ben');
  expect(await same()).toContain('Ben 0 HZ');
  // Direkt nach dem Eintragen kommt derselbe Stand noch einmal vom Server. Das Fenster bleibt trotzdem offen.
  await button(anna, 'Runde eintragen').click();
  await anna.waitForTimeout(900);
  await expect(anna.getByRole('dialog')).toBeVisible();
  await anna.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();
  await note(anna, 'Ben', 'Schock aus', 'Cem');
  await same();

  // Annas Handy ist leer, sie macht auf einem anderen weiter.
  const stand = await board(anna);
  await anna.context().close();
  anna = await device(browser, 'Anna');
  await button(anna, /Stammtisch/).click();
  await expect(anna.getByRole('heading', { name: 'Finale' })).toBeVisible();
  expect(await same()).toEqual(stand);
  await note(anna, 'Cem', 'Schock aus', 'Ben');
  await same();
  for (const page of [anna, ...others]) {
    await expect(page.getByRole('heading', { name: 'Ben verliert das Spiel' })).toBeVisible();
    await button(page, 'Zurück in den Raum').click();
    await expect(page.locator('.standings tbody tr')).toHaveCount(5);
    await expect(page.locator('.standings tbody tr').filter({ hasText: 'Ben' })).toHaveText('Ben11');
  }
});
