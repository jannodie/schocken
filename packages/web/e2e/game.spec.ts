import { expect, test, type Page } from '@playwright/test';
import { createRng } from '@schocken/engine';
import { act, closeRecap, leaveOpening, newSession, type Session } from '../src/session.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });
/** Etwas länger als der Schutz vor Doppeltippen. */
const settle = (page: Page) => page.waitForTimeout(360);

async function startGame(page: Page, names: string[]) {
  await page.goto('/');
  await button(page, 'Lokal').click();
  for (let i = 3; i < names.length; i++) await button(page, 'Spieler hinzufügen').click();
  for (let i = 3; i > names.length; i--) await button(page, `Spieler ${i} entfernen`).click();
  for (const [i, name] of names.entries()) await page.getByLabel(`Name von Spieler ${i + 1}`, { exact: true }).fill(name);
  await button(page, 'Um den Beginn würfeln').click();
  await settle(page);
  await button(page, '1. Halbzeit starten').click();
  await settle(page);
}

async function expectNoSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

test('eine komplette Partie ist durchspielbar', async ({ page }) => {
  // Der Doppeltipp-Schutz hängt an performance.now; die Pausen am Tisch an setTimeout; mit schneller Uhr spielt der Test zügig.
  await page.addInitScript(() => {
    const real = performance.now.bind(performance);
    performance.now = () => real() * 1000;
    const timeout = window.setTimeout.bind(window);
    window.setTimeout = ((fn: () => void, ms = 0) => timeout(fn, ms / 100)) as typeof window.setTimeout;
  });
  const errors = collectErrors(page);
  await startGame(page, ['Anna', 'Ben', 'Cem']);

  const seen = new Set<string>();
  const order = [
    'Nächste Runde', '2. Halbzeit starten', 'Finale starten', 'Alle würfeln',
    'deckt auf', 'Sechsen umdrehen', 'Stehen lassen', 'Würfel würfeln',
  ];
  let turns = 0;
  for (; turns < 3000; turns++) {
    await page.locator('.actions button').first().waitFor();
    if (await button(page, 'Nochmal spielen').isVisible()) break;
    const labels = await page.locator('.actions button:enabled').allTextContents();
    const options = order.filter((o) => labels.some((l) => l.includes(o)));
    // Stehenlassen nur ab und zu, sonst käme der normale Ablauf nie dran.
    const pick = options.find((o) => o !== 'Stehen lassen' || turns % 3 === 0);
    if (!pick) throw new Error(`Keine Aktion möglich: ${labels.join(', ')}`);
    seen.add(pick);
    await page.locator('.actions button:enabled', { hasText: pick }).click();
  }
  await expect(page.getByRole('heading', { name: /verliert das Spiel/ })).toBeVisible();
  for (const label of ['Stehen lassen', 'Würfel würfeln', '2. Halbzeit starten']) expect(seen).toContain(label);
  await button(page, 'Nochmal spielen').click();
  await expect(button(page, '1. Halbzeit starten')).toBeVisible();
  expect(errors).toEqual([]);
});

test('1. und 2. Wurf sind offen, der 3. bleibt bis zum Aufdecken unter dem Becher', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  const shown = page.locator('.seat.is-shown');
  const starter = (await shown.locator('.name').textContent())!;
  const seat = page.locator('.seat', { hasText: starter });
  const stage = page.locator('.stage');
  await button(page, 'Alle würfeln').click();
  // Offen liegt nur der Wurf des Spielers am Zug, der andere bleibt unter dem Becher.
  await expect(page.locator('.seat .die')).toHaveCount(3);
  await expect(page.locator('.seat .mini-hidden')).toHaveCount(3);
  await settle(page);

  const slots = page.locator('.die-slot');
  await slots.first().click();
  await expect(slots.first()).toHaveAttribute('aria-pressed', 'true');
  await button(page, '2 Würfel würfeln').click();
  await settle(page);
  // Beiseitegelegte Würfel rücken weg vom Becher, auf die Seite ihres Spielers.
  await expect(slots.last()).toBeDisabled();
  await expect(page.locator('.parked .die-slot')).toHaveCount(1);
  const middle = async (selector: string) => { const box = (await page.locator(selector).boundingBox())!; return box.x + box.width / 2; };
  const [parkedX, seatX, tableX] = [await middle('.parked .die-slot'), await middle('.seat.is-shown'), await middle('.tabletop')];
  expect(Math.sign(parkedX - tableX)).toBe(Math.sign(seatX - tableX));
  // Der 1. Wurf bleibt stehen: ein Würfel behalten, zwei neu gewürfelt.
  await expect(stage.locator('.history li')).toHaveCount(1);
  await expect(stage.locator('.was-kept')).toHaveCount(1);
  await expect(stage.locator('.was-rolled')).toHaveCount(2);
  await button(page, '2 Würfel würfeln').click();

  // Kurz sieht man noch den Werfer mit stehendem Becher, aber keine Knöpfe mehr.
  await expect(stage.getByRole('img', { name: '2 verdeckte Würfel' })).toBeVisible();
  await expect(page.locator('.actions button')).toHaveCount(0);
  await expect(stage.locator('.history li')).toHaveCount(2);
  // Danach ist der Nächste dran.
  await expect(shown.locator('.name')).not.toHaveText(starter);
  await expect(seat).toContainText('2 verdeckt');
  await expect(seat.locator('.die')).toHaveCount(1);

  await button(page, 'Stehen lassen').click();
  await button(page, `${starter} deckt auf`).click();
  await expect(seat.locator('.die')).toHaveCount(3);
});

test('Stehenlassen ist beim Startspieler der Wurfstop, die anderen bleiben verdeckt', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  await button(page, 'Alle würfeln').click();
  await settle(page);
  // Wer noch nicht dran war, liegt unter dem Becher.
  const waiting = page.locator('.seat:not(.is-shown)');
  await expect(waiting.locator('.mini-hidden')).toHaveCount(3);
  await expect(waiting.locator('.die')).toHaveCount(0);
  await expect(button(page, /Stehen lassen/)).toContainText('Wurfstop: alle höchstens 1 Wurf');
  await button(page, /Stehen lassen/).click();
  await settle(page);
  // Der Startspieler liegt offen und zählt von selbst, angetippt wird nur der verdeckte Becher.
  await expect(button(page, /zeigt die Hand/)).toHaveCount(0);
  await button(page, /deckt auf/).click();
  await button(page, /Nächste Runde|Halbzeit starten/).click();
  await settle(page);

  // Macht der Startspieler alle drei Würfe, hat der Nächste keinen Wurfstop.
  await button(page, 'Alle würfeln').click();
  await settle(page);
  for (let i = 0; i < 2; i++) {
    await button(page, /Würfel würfeln/).click();
    await settle(page);
  }
  await expect(page.getByText('1. von 3 Würfen')).toBeVisible();
  await expect(button(page, /Stehen lassen/)).toBeVisible();
  await expect(button(page, /Stehen lassen/)).not.toContainText('Wurfstop');
});

test('Doppeltippen verbraucht nur einen Wurf und Neuladen behält den Stand', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  await button(page, 'Alle würfeln').click();
  await settle(page);
  await button(page, '3 Würfel würfeln').dblclick();
  const heading = page.getByText('2. von 3 Würfen');
  await expect(heading).toBeVisible();
  const dice = await page.locator('.die-slot svg').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  await page.reload();
  await button(page, 'Weiterspielen').click();
  await expect(heading).toBeVisible();
  expect(await page.locator('.die-slot svg').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).toEqual(dice);
});

test('passt mit zehn langen Namen auf ein schmales Handy', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await startGame(page, Array.from({ length: 10 }, (_, i) => `Maximilianus W${i}`));
  await expectNoSidewaysScroll(page);
  // Lauter Sechsen: Dann stehen alle vier Knöpfe da.
  await page.evaluate(() => { crypto.getRandomValues = (a) => { (a as unknown as Uint32Array)[0] = 0xffffffff; return a; }; });
  await button(page, 'Alle würfeln').click();
  await settle(page);
  await expect(button(page, /Würfel würfeln/)).toBeInViewport();
  await expect(button(page, /Wurfstop/)).toBeInViewport();
  await expect(button(page, 'Sechsen umdrehen')).toBeInViewport();
  // Eine beiseitegelegte Sechs zählt nicht fürs Umdrehen.
  await page.locator('.die-slot').first().click();
  await expect(button(page, 'Sechsen umdrehen')).toBeHidden();
  await page.locator('.die-slot').first().click();
  await expect(button(page, 'Sechsen umdrehen')).toBeInViewport();
  // Der ganze Tisch passt ohne Scrollen.
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: 'test-results/zehn-spieler.png' });
  await button(page, 'Menü').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoSidewaysScroll(page);
});

for (const count of [2, 3, 5, 10]) test(`beiseitegelegte Würfel verdecken nichts, ${count} Spieler`, async ({ page }) => {
  await startGame(page, Array.from({ length: count }, (_, i) => `Spieler ${i + 1}`));
  await button(page, 'Alle würfeln').click();
  await settle(page);
  await page.locator('.die-slot').first().click();
  await button(page, '2 Würfel würfeln').click();
  await settle(page);
  for (const [width, height] of [[1920, 950], [1333, 769], [1024, 700], [768, 1024], [390, 844], [375, 667], [320, 568], [812, 375]] as const) {
    await page.setViewportSize({ width, height });
    const hits = await page.evaluate(() => {
      const found: string[] = [];
      const dice = document.querySelector('.dice')!, was = dice.className;
      for (const side of ['is-left', 'is-right']) {
        dice.className = was.replace(/is-(left|right)/, side);
        // Der Becher zählt an seinem Platz, nicht am Ende seiner Bewegung.
        document.querySelectorAll<HTMLElement>('.cup-big').forEach((cup) => { cup.style.animation = 'none'; });
        const inner = document.querySelectorAll('.cup-big, .stage h2, .stage > p, .history, .die-slot, .die-slot .die, .die-slot > span');
        const outer = document.querySelectorAll('.pot, .seat, .bar h1, .gear');
        for (const a of inner) for (const b of outer) {
          const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
          const x = Math.min(p.right, q.right) - Math.max(p.left, q.left), y = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
          if (x > 1 && y > 1) found.push(`${side}: ${a.className || a.tagName} auf ${b.className} ${Math.round(x)}x${Math.round(y)}`);
        }
      }
      dice.className = was;
      const cup = document.querySelector('.cup-big')?.getBoundingClientRect(), parked = document.querySelector('.parked .die')!.getBoundingClientRect();
      if (cup && Math.min(cup.right, parked.right) - Math.max(cup.left, parked.left) > 1) found.push('Becher auf beiseitegelegtem Würfel');
      return found;
    });
    expect.soft(hits, `${width}x${height}`).toEqual([]);
  }
});

test('doppelte Namen werden abgelehnt', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Lokal').click();
  await page.getByLabel('Name von Spieler 1').fill('Anna');
  await page.getByLabel('Name von Spieler 2').fill('anna ');
  await button(page, 'Um den Beginn würfeln').click();
  await expect(page.getByRole('alert')).toHaveText('Jeder Name darf nur einmal vorkommen.');
});

test('Wurfstop bei 2 kommt groß ins Bild, nur einmal, und lässt sich wegtippen', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  await button(page, 'Alle würfeln').click();
  await settle(page);
  await button(page, '3 Würfel würfeln').click();
  await settle(page);
  await button(page, /Stehen lassen/).click();
  const call = page.locator('.stop-call');
  await expect(call).toBeVisible();
  await expect(call.getByRole('alert')).toContainText('Für alle ist nach 2 Würfen Schluss.');
  await expectNoSidewaysScroll(page);
  await call.click();
  await expect(call).toHaveCount(0);
  // Nach dem Wegtippen ist sofort der Nächste dran, mit höchstens zwei Würfen.
  await expect(page.getByText('1. von 2 Würfen')).toBeVisible();
  await page.reload();
  await button(page, 'Weiterspielen').click();
  await expect(page.getByText('1. von 2 Würfen')).toBeVisible();
  await expect(call).toHaveCount(0);
});

test('Wurfstop-Overlay verschwindet von selbst, auch ohne Animationen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startGame(page, ['Anna', 'Ben']);
  await button(page, 'Alle würfeln').click();
  await settle(page);
  await button(page, /Stehen lassen/).click();
  await expect(page.locator('.stop-call')).toBeVisible();
  await expect(page.locator('.stop-call')).toHaveCount(0);
  await expect(button(page, /deckt auf/)).toBeVisible();
});

test('Abbrechen fragt erst nach', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  await button(page, 'Menü').click();
  await button(page, 'Spiel abbrechen').click();
  await button(page, 'Weiterspielen').click();
  await expect(button(page, 'Alle würfeln')).toBeVisible();
  await button(page, 'Menü').click();
  // Das Menü beginnt wieder von vorn, nicht bei der Rückfrage.
  await button(page, 'Spiel abbrechen').click();
  await button(page, 'Ja, abbrechen').click();
  // Zurück im Hauptmenü, und die Partie ist wirklich weg.
  await expect(button(page, 'Lokal')).toBeVisible();
  await expect(button(page, 'Weiterspielen')).toHaveCount(0);
});

/** Spielt eine Partie ohne Browser bis zum ersten Wurf der 2. Halbzeit. */
function secondHalf(names: string[]): Session {
  const rng = createRng(11);
  let s = leaveOpening(newSession(names, {}, rng));
  while (s.recap || s.game.stage !== 'half-2' || s.game.half.round.phase !== 'throws') {
    const { phase } = s.game.half.round;
    s = s.recap ? closeRecap(s)
      : act(s, phase === 'first-roll' ? { type: 'roll-all' } : phase === 'reveal' ? { type: 'reveal' } : { type: 'stay' }, rng);
  }
  return s;
}

for (const [width, height] of [[320, 640], [375, 812], [667, 375], [812, 375]] as const) {
  test(`Menü passt ohne Scrollen auf ${width}x${height} und markiert die eigene Hand`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const session = secondHalf(['Maximilianus W1', 'Ben', 'Cem']);
    await page.addInitScript((s) => localStorage.setItem('schocken.session.v2', s), JSON.stringify(session));
    await page.goto('/');
    await button(page, 'Weiterspielen').click();
    await button(page, 'Menü').click();
    await button(page, /^Hände/).click();
    const menu = page.getByRole('dialog');
    await expect(menu.locator('.ranks li')).toHaveCount(6);
    await expect(menu.locator('.is-own')).toHaveCount(1);
    await expect(menu.locator('.is-own')).toContainText('Hand von');
    // Abbrechen steht auf der ersten Seite des Menüs.
    await button(page, 'Zurück zum Menü').click();
    await expect(button(page, 'Spiel abbrechen')).toBeInViewport({ ratio: 1 });
    // Nichts scrollt, und kein Name ist breiter als seine Spalte.
    expect(await menu.evaluate((d) => [d.scrollHeight - d.clientHeight, d.scrollWidth - d.clientWidth,
      [...d.querySelectorAll('.rank')].filter((r) => r.scrollWidth > r.clientWidth).length])).toEqual([0, 0, 0]);
    await button(page, 'Weiterspielen').click();
    await expect(menu).toHaveCount(0);
  });
}

for (const [width, height, count] of [[812, 375, 5], [667, 375, 10], [375, 812, 8]] as const) {
  test(`alles liegt frei bei ${width}x${height} mit ${count} Spielern und Halbzeit-Chip`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript((s) => localStorage.setItem('schocken.session.v2', s),
      JSON.stringify(secondHalf(Array.from({ length: count }, (_, i) => `Spieler ${i}`))));
    await page.goto('/');
    await button(page, 'Weiterspielen').click();
    await settle(page);
    await expect(page.locator('.seat .half-chip')).toHaveCount(1);
    await expect(page.locator('.actions button')).not.toHaveCount(0);
    for (const target of [...await page.locator('.die-slot').all(), ...await page.locator('.actions button').all()]) {
      await expect(target).toBeInViewport({ ratio: 1 });
      // `trial` schlägt fehl, wenn etwas anderes darüber liegt.
      if (await target.isEnabled()) await target.click({ trial: true });
    }
    const cut = await page.evaluate(() => [...document.querySelectorAll('.seat *:not(.sr)')].filter((e) => {
      const r = e.getBoundingClientRect();
      return r.width > 1 && (r.left < 0 || r.right > innerWidth);
    }).length);
    expect(cut).toBe(0);
    await expectNoSidewaysScroll(page);
  });
}

test('Hauptmenü führt zur laufenden Partie zurück und verliert sie nicht', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await expect(button(page, 'Weiterspielen')).toHaveCount(0);
  await button(page, 'Hände').click();
  await expect(page.locator('.ranks li')).toHaveCount(6);
  await expect(button(page, 'Spiel abbrechen')).toHaveCount(0);
  await button(page, 'Schließen').click();
  await startGame(page, ['Anna', 'Ben']);
  await page.reload();
  await expect(button(page, 'Weiterspielen')).toContainText('1. Halbzeit, Runde 1: Anna, Ben');
  // Wer nur nachsieht und zurückgeht, behält die Partie. Die Namen stehen schon da.
  await button(page, 'Lokal').click();
  await expect(page.getByLabel('Name von Spieler 1')).toHaveValue('Anna');
  await button(page, 'Zurück').click();
  await button(page, 'Weiterspielen').click();
  await expect(button(page, 'Alle würfeln')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [width, height] of [[320, 568], [375, 812], [667, 375], [1280, 800]] as const) {
  test(`Hauptmenü passt auf ${width}x${height}, auch mit zehn Namen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript((s) => localStorage.setItem('schocken.session.v2', s),
      JSON.stringify(secondHalf(Array.from({ length: 10 }, (_, i) => `Maximilianus W${i}`))));
    await page.goto('/');
    for (const name of ['Weiterspielen', 'Online', 'Lokal', 'Kneipe', 'Shop', 'Hände']) await expect(button(page, name)).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await expectNoSidewaysScroll(page);
    const title = (await page.getByRole('heading', { name: 'Schocken' }).boundingBox())!;
    expect(title.x).toBeGreaterThanOrEqual(0);
    expect(title.x + title.width).toBeLessThanOrEqual(width);
  });
}

test('gegen zwei Computer läuft eine Partie bis zum Ende', async ({ page }) => {
  await page.addInitScript(() => {
    const real = performance.now.bind(performance);
    performance.now = () => real() * 1000;
    const timeout = window.setTimeout.bind(window);
    window.setTimeout = ((fn: () => void, ms = 0) => timeout(fn, ms / 100)) as typeof window.setTimeout;
  });
  const errors = collectErrors(page);
  await page.goto('/');
  await button(page, 'Lokal').click();
  for (const i of [1, 2, 3]) await page.getByLabel(`Wer spielt auf Platz ${i}`).selectOption('mittel');
  await button(page, 'Um den Beginn würfeln').click();
  await expect(page.getByRole('alert')).toHaveText('Mindestens ein Mensch muss mitspielen.');
  await page.getByLabel('Wer spielt auf Platz 1').selectOption('');
  await page.getByLabel('Name von Spieler 1').fill('Anna');
  await page.getByLabel('Wer spielt auf Platz 3').selectOption('schwer');
  await button(page, 'Um den Beginn würfeln').click();
  await button(page, '1. Halbzeit starten').click();
  await expect(page.locator('.seat .name').nth(1)).toHaveText('Computer 2');
  const end = button(page, 'Nochmal spielen');
  const mine = page.locator('.actions button:enabled').first();
  for (let i = 0; i < 1500 && !(await end.isVisible()); i++) {
    await mine.waitFor();
    if (await end.isVisible()) break;
    // Eigene Züge gibt es nur, wenn Anna in der Mitte steht.
    if (await page.locator('.actions').getByText('Stehen lassen').isVisible()) {
      await expect(page.locator('.stage h2')).toContainText('Anna');
    }
    await mine.click();
  }
  await expect(page.getByRole('heading', { name: /verliert das Spiel/ })).toBeVisible();
  // Münzen gibt es genau einmal, auch nach dem Neuladen.
  const reward = Number((await page.locator('.reward strong').textContent())!.match(/\d+/)![0]);
  expect([5, 10, 20]).toContain(reward);
  await page.reload();
  await expect(button(page, 'Shop')).toContainText(String(reward));
  await expect(button(page, 'Weiterspielen')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('der Computer wartet, solange das Menü offen ist', async ({ page }) => {
  // Seed so gewählt, dass der Computer beginnt.
  let seed = 1;
  const start = (n: number) => leaveOpening(newSession(['Anna', 'Robo'], {}, createRng(n), [null, 'mittel']));
  while (start(seed).game.half.starter !== 'p2') seed++;
  await page.addInitScript((s) => localStorage.setItem('schocken.session.v2', s), JSON.stringify(start(seed)));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await button(page, 'Weiterspielen').click();
  await expect(page.getByText('Robo ist am Zug')).toBeVisible();
  await button(page, 'Menü').click();
  await page.waitForTimeout(1600);
  await expect(page.locator('.stage h2')).toHaveText('Robo beginnt die Runde');
  await button(page, 'Weiterspielen').click();
  await expect(page.getByText(/von 3 Würfen/)).toBeVisible();
});

test('Namensliste passt mit Computergegnern auf ein schmales Handy', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await button(page, 'Lokal').click();
  await page.getByLabel('Wer spielt auf Platz 2').selectOption('schwer');
  await expectNoSidewaysScroll(page);
  await page.screenshot({ path: 'test-results/setup-320.png' });
});

test('Shop: kaufen, anlegen, und der Skin bleibt nach dem Neuladen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('schocken.wallet.v1', JSON.stringify({ coins: 100 })));
  await page.reload();
  const color = () => page.locator('.die-body').first().evaluate((e) => getComputedStyle(e).fill);
  const before = await color();
  await button(page, 'Shop').click();
  await expect(button(page, 'Rubin für 120 Münzen kaufen')).toBeDisabled();
  await button(page, 'Kohle für 60 Münzen kaufen').click();
  await expect(button(page, 'Kohle liegt auf dem Tisch')).toBeVisible();
  await expect(button(page, 'Jade für 60 Münzen kaufen')).toBeDisabled();
  await expect(page.locator('.setup-head .coins')).toContainText('40');
  await expectNoSidewaysScroll(page);
  await button(page, 'Zurück').click();
  expect(await color()).not.toBe(before);
  await page.reload();
  expect(await color()).not.toBe(before);
});

test('der Tisch passt auch auf ein sehr kleines Handy', async ({ page }) => {
  await page.addInitScript((s) => localStorage.setItem('schocken.session.v2', s), JSON.stringify(secondHalf(['Anna', 'Ben', 'Cem', 'Dana', 'Elif'])));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await button(page, 'Weiterspielen').click();
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  await expectNoSidewaysScroll(page);
});

test('Zahnrad: Regeln als Unterpunkt, Größe in drei Stufen und gemerkt', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  const die = () => page.locator('.table').evaluate((t) => getComputedStyle(t).getPropertyValue('--die'));
  const fontSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const medium = await fontSize();
  await button(page, 'Menü').click();
  await button(page, /^Regeln/).click();
  await expect(page.getByRole('dialog')).toContainText('Wurfstop');
  await button(page, 'Zurück zum Menü').click();
  const slider = page.getByRole('slider', { name: /Größe/ });
  await slider.press('ArrowRight');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Groß');
  expect(await fontSize()).toBeGreaterThan(medium);
  expect(await die()).toContain('1.14');
  await page.reload();
  await button(page, 'Weiterspielen').click();
  expect(await fontSize()).toBeGreaterThan(medium);
});

test('das Rundenergebnis kommt als Popup über den Tisch', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  await button(page, 'Alle würfeln').click();
  await settle(page);
  await button(page, /Stehen lassen/).click();
  await settle(page);
  await button(page, /deckt auf/).click();
  const popup = page.getByRole('dialog', { name: 'Ergebnis' });
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('heading')).toBeVisible();
  // Das Zahnrad bleibt erreichbar.
  await button(page, 'Menü').click();
  await button(page, 'Weiterspielen').click();
  await popup.getByRole('button', { name: /Nächste Runde|Halbzeit starten/ }).click();
  await expect(popup).toHaveCount(0);
});

test('Würfeln sitzt unten, wo vorher „Alle würfeln“ war, Stehen lassen darüber', async ({ page }) => {
  await startGame(page, ['Anna', 'Ben']);
  const all = (await button(page, 'Alle würfeln').boundingBox())!;
  await button(page, 'Alle würfeln').click();
  await settle(page);
  const roll = (await button(page, /Würfel würfeln/).boundingBox())!;
  const stay = (await button(page, /Stehen lassen/).boundingBox())!;
  expect(stay.y + stay.height).toBeLessThanOrEqual(roll.y);
  expect(Math.abs(roll.y + roll.height - (all.y + all.height))).toBeLessThanOrEqual(8);
});
