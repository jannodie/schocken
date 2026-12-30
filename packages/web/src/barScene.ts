import { lampSpots, reflect, tint } from './barLight.ts';
import { walnut } from './wood.ts';

/** Zeichnet die Kneipe für das Hauptmenü, Pixel für Pixel. Alle Maße sind Bildpunkte der kleinen Leinwand. */
type Ctx = CanvasRenderingContext2D;

/** Fester Pseudozufall aus der Position: Die Flaschen stehen bei jedem Zeichnen gleich. */
const pick = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function box(c: Ctx, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
/** Gefüllte Ellipse ohne Kantenglättung. */
function oval(c: Ctx, cx: number, cy: number, rx: number, ry: number, color: string) {
  c.fillStyle = color;
  for (let y = Math.ceil(-ry); y <= ry; y++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)));
    if (half > 0) c.fillRect(Math.round(cx) - half, Math.round(cy + y), half * 2, 1);
  }
}
function planks(c: Ctx, x: number, y: number, w: number, h: number, light = 0) {
  if (w <= 0 || h <= 0) return;
  const image = c.createImageData(w, h);
  for (let j = 0, i = 0; j < h; j++) {
    for (let k = 0; k < w; k++, i += 4) {
      const [r, g, b] = walnut(x + k + 400, y + j);
      image.data.set([r + light, g + light * 0.7, b + light * 0.5, 255], i);
    }
  }
  c.putImageData(image, x, y);
}

const GLASS = [
  ['#7a3f12', '#a85f1f', '#d99a4a'], ['#1f4a2e', '#2f6b42', '#6fa87a'], ['#8f8a6a', '#b9b48f', '#e8e4c4'],
  ['#5c1a1a', '#8a2a26', '#c96a5a'], ['#2c3f5c', '#42608a', '#8fb0d4'], ['#3a2412', '#5c3a1c', '#96683a'],
] as const;

/** Eine Flasche, Füße auf `floor`. Liefert ihre Breite. */
function bottle(c: Ctx, x: number, floor: number, seed: number): number {
  const [dark, mid, light] = GLASS[Math.floor(pick(seed) * GLASS.length)]!;
  const shape = Math.floor(pick(seed + 0.5) * 4);
  const [w, body, neck, neckW] = ([[7, 15, 9, 3], [9, 12, 5, 3], [8, 18, 5, 4], [6, 13, 11, 2]] as const)[shape]!;
  const top = floor - body - neck;
  const nx = x + Math.floor((w - neckW) / 2);
  box(c, nx, top, neckW, neck, dark);
  box(c, nx, top - 2, neckW, 2, pick(seed + 0.2) > 0.5 ? '#c9a24a' : '#241812');
  box(c, x + 1, floor - body - 1, w - 2, 1, dark);
  box(c, x, floor - body, w, body, mid);
  box(c, x + w - 2, floor - body, 2, body, dark);
  box(c, x + 1, floor - body + 1, 1, body - 3, light);
  const label = pick(seed + 0.7) > 0.5 ? '#e6d7b0' : '#c8b58a';
  box(c, x, floor - Math.round(body * 0.65), w - 1, Math.round(body * 0.4), label);
  box(c, x + 1, floor - Math.round(body * 0.5), w - 3, 1, dark);
  return w;
}

/** Bierglas mit Schaum; ohne `fill` steht es leer im Regal. `rise` lässt die Bläschen steigen. */
function beer(c: Ctx, x: number, floor: number, h: number, fill: boolean, rise = 0): number {
  const w = Math.round(h * 0.55);
  box(c, x - 1, floor - h, w + 2, h, 'rgba(220,235,230,0.22)');
  box(c, x - 1, floor - h, 1, h, '#a9bdb6');
  box(c, x + w, floor - h, 1, h, '#7d9189');
  if (fill) {
    box(c, x, floor - h + 4, w, h - 5, '#d98f1f');
    box(c, x, floor - h + 4, Math.ceil(w / 3), h - 5, '#f0b53f');
    box(c, x - 1, floor - h - 1, w + 2, 5, '#f5ead0');
    box(c, x, floor - h - 2, w - 2, 1, '#fff8e6');
    box(c, x + w - 3, floor - h + 4, 2, 2, '#f5ead0');
    for (let i = 0; i < 4; i++) {
      const span = h - 9;
      box(c, x + 2 + ((i * 5) % (w - 3)), floor - 3 - ((rise + i * 4) % span), 1, 1, '#ffe39a');
    }
  }
  box(c, x - 1, floor - 1, w + 2, 1, '#c9d8d2');
  return w + 2;
}

/** Rückwand mit Regalen, von oben bis zur Theke. */
export function drawWall(c: Ctx, W: number, bar: number) {
  planks(c, 0, 0, W, bar, -10);
  const cx = Math.floor(W / 2);
  for (let shelf = 0, y = bar - 22; y > 20; shelf++, y -= 38) {
    // Warmes Licht hinter den Flaschen, nach oben in Stufen dunkler
    for (const [h, color] of [[34, 'rgba(255,170,70,0.07)'], [22, 'rgba(255,170,70,0.09)'], [10, 'rgba(255,190,90,0.13)']] as const) box(c, 0, y - h, W, h, color);
    for (let x = 3 + Math.floor(pick(shelf + 9) * 4), i = 0; x < W - 6; i++) {
      const seed = shelf * 50 + i + 3;
      const kind = pick(seed + 0.31);
      x += (kind < 0.2 ? beer(c, x + 1, y, 13, false) : bottle(c, x, y, seed)) + 2 + Math.floor(pick(seed + 0.9) * 2);
    }
    box(c, 0, y, W, 1, '#8a5a38');
    box(c, 0, y + 1, W, 3, '#4f3423');
    // Das Brett wirft Schatten auf die Reihe darunter
    tint(c, [0, y + 4, W, 14], [8, 4, 6], 0.75, (_, py) => 1 - (py - y - 4) / 14);
  }
  // Pfosten gliedern die Wand
  for (let x = cx - 58; x > -8; x -= 116) for (const at of [x, 2 * cx - x - 5]) {
    box(c, at, 0, 5, bar, '#3a2419'); box(c, at, 0, 1, bar, '#6b472f'); box(c, at + 4, 0, 1, bar, '#1f120c');
    // In den Winkeln neben dem Pfosten sammelt sich Schatten
    tint(c, [at - 6, 0, 6, bar], [8, 4, 6], 0.55, (px) => (px - at + 7) / 7);
    tint(c, [at + 5, 0, 9, bar], [8, 4, 6], 0.65, (px) => 1 - (px - at - 5) / 9);
  }
  // Die Wand tritt zurück, damit der Barkeeper vorn steht
  box(c, 0, 0, W, bar, 'rgba(14,8,6,0.36)');
  for (let i = 0; i < 6; i++) box(c, 0, 0, W, 34 - i * 5, 'rgba(10,6,4,0.16)');
  // Dunkler Saum, wo die Wand hinter dem Tresen verschwindet, und der Schatten des Wirts
  tint(c, [0, bar - 14, W, 14], [8, 4, 6], 0.6, (_, y) => (y - bar + 14) / 14);
  tint(c, [cx - 60, bar - 112, 124, 112], [8, 4, 6], 0.7, (x, y) => {
    const head = 1 - Math.hypot((x - cx - 4) / 32, (y - bar + 66) / 40), body = 1 - Math.hypot((x - cx - 4) / 54, (y - bar + 6) / 56);
    return Math.max(head, body) * 2.2;
  });
}

export function drawLamps(c: Ctx, W: number, y: number) {
  for (const at of lampSpots(W)) {
    box(c, at, 0, 1, y, '#120b08');
    for (let i = 0; i < 4; i++) box(c, at - 5 - i * 2, y + i * 2, 11 + i * 4, 2, i === 0 ? '#c9a24a' : i === 3 ? '#1c4a35' : '#2c6b4c');
    box(c, at - 9, y + 2, 2, 4, '#6fae8c');
    box(c, at - 4, y + 8, 9, 2, '#fff0b8');
  }
}

const K = '#160d0a';
/** Der Wirt. Ursprung ist die Thekenkante in der Mitte, alles darüber hat negative Höhe. */
export function drawKeeper(c: Ctx, cx: number, bar: number, { blink, wipe, breath }: { blink: boolean; wipe: number; breath: number }) {
  const at = (x: number, y: number, w: number, h: number, color: string) => box(c, cx + x, bar + y, w, h, color);
  const ov = (x: number, y: number, rx: number, ry: number, color: string) => oval(c, cx + x, bar + y, rx, ry, color);
  const skin = '#d3946a', skinLight = '#e8b48a', skinDark = '#a9694a', flush = '#c7604a';
  const shirt = '#eadfc6', shirtDark = '#bfb092', shirtDeep = '#96876b';
  const vest = '#2b4a3c', vestDark = '#1b3228', vestLight = '#3f6653';
  const grey = '#cfcabd', greyLight = '#efebdf', greyDark = '#999384', greyDeep = '#6d685d';

  // Rumpf mit Bauch
  ov(0, -14, 35, 36, K); at(-34, -16, 68, 16, K);
  ov(0, -14, 34, 35, shirt); at(-33, -16, 66, 16, shirt);
  at(24, -34, 9, 34, shirtDark); ov(25, -30, 8, 12, shirtDark);
  // Weste, spannt über dem Bauch
  ov(0, -12, 24, 34, vestDark); ov(-2, -12, 22, 33, vest); at(-24, -12, 46, 12, vest); at(18, -12, 6, 12, vestDark);
  at(-20, -30, 1, 24, vestLight); at(-1, -32, 1, 32, vestDark);
  for (const y of [-26, -18, -10, -3]) { at(1, y, 3, 3, '#8a6a24'); at(1, y, 2, 2, '#e0b950'); }
  at(6, -13, 12, 1, vestDark); at(6, -12, 12, 1, vestLight);
  // Handtuch über der Schulter
  at(-29, -44, 11, 30, K); at(-28, -44, 9, 29, '#f3eee0'); at(-28, -44, 2, 29, '#fffaf0');
  for (const y of [-22, -19]) at(-28, y, 9, 1, '#b8443a');
  at(-28, -47, 9, 4, '#f3eee0');

  const y0 = breath;
  // Kopf
  ov(-17, -66 + y0, 4, 6, K); ov(17, -66 + y0, 4, 6, K);
  ov(-17, -66 + y0, 3, 5, skin); ov(17, -66 + y0, 3, 5, skinDark); at(-18, -67 + y0, 2, 3, skinDark);
  ov(0, -66 + y0, 18, 21, K);
  ov(0, -66 + y0, 17, 20, skin); at(12, -76 + y0, 4, 18, skinDark); at(-13, -76 + y0, 3, 12, skinLight);
  // Vollbart, mit Strähnen
  ov(0, -52 + y0, 19, 15, K); ov(0, -52 + y0, 18, 14, greyDark);
  ov(-2, -53 + y0, 15, 13, '#b9b3a5'); at(-17, -66 + y0, 4, 14, '#b9b3a5'); at(13, -66 + y0, 4, 14, greyDark);
  for (const [x, y, h] of [[-13, -52, 7], [-9, -47, 7], [-4, -45, 6], [2, -46, 7], [7, -48, 7], [12, -53, 8]] as const) at(x, y + y0, 1, h, greyDeep);
  for (const [x, y, h] of [[-11, -51, 6], [-6, -46, 6], [0, -45, 5], [5, -48, 6]] as const) at(x, y + y0, 1, h, greyLight);
  // Wangen, Falten
  at(-13, -66 + y0, 6, 4, flush); at(8, -66 + y0, 5, 4, '#ad4f3e'); at(-12, -65 + y0, 2, 1, '#e08a72');
  at(-11, -78 + y0, 20, 1, skinDark);
  // Augen
  for (const x of [-10, 4]) {
    if (blink) at(x, -70 + y0, 6, 1, K);
    else { at(x, -72 + y0, 6, 4, '#f7f0e0'); at(x + 2, -72 + y0, 3, 4, '#3a5a6b'); at(x + 3, -71 + y0, 1, 2, K); at(x, -73 + y0, 6, 1, skinDark); }
    at(x, -67 + y0, 6, 1, skinDark);
  }
  // Buschige Brauen
  at(-12, -77 + y0, 9, 3, greyLight); at(-13, -75 + y0, 3, 3, grey); at(-5, -75 + y0, 2, 2, grey);
  at(4, -77 + y0, 9, 3, grey); at(11, -75 + y0, 3, 3, greyDark); at(4, -75 + y0, 2, 2, greyDark);
  // Schnurrbart, darunter der Mund
  at(-4, -51 + y0, 9, 2, '#5c241d');
  ov(-9, -56 + y0, 12, 5, greyDeep); ov(9, -56 + y0, 12, 5, greyDeep);
  ov(-9, -57 + y0, 11, 5, greyLight); ov(9, -57 + y0, 11, 5, '#ddd8cb');
  at(-21, -56 + y0, 4, 6, greyDeep); at(17, -56 + y0, 4, 6, greyDeep); at(-20, -57 + y0, 3, 6, greyLight); at(17, -57 + y0, 3, 6, '#ddd8cb');
  for (const x of [-16, -11, -6, 6, 11, 16]) at(x, -57 + y0, 1, 4, greyDark);
  // Knollennase
  ov(0, -64 + y0, 6, 5, '#8f3f33'); ov(0, -65 + y0, 5, 5, flush); at(-3, -68 + y0, 3, 2, '#eb9d86'); at(-1, -72 + y0, 2, 4, skinLight);
  // Schiebermütze
  ov(0, -85 + y0, 21, 9, K); ov(0, -86 + y0, 20, 8, '#5f5240'); ov(-4, -88 + y0, 14, 5, '#7d6d55');
  for (let x = -17; x < 18; x += 5) at(x, -87 + y0, 1, 6, '#4a3f31');
  for (const y of [-89, -84]) at(-16, y + y0, 32, 1, '#8c7b60');
  at(-19, -81 + y0, 38, 4, K); at(-18, -81 + y0, 36, 3, '#4a3f31'); at(-18, -81 + y0, 36, 1, '#8c7b60'); at(-1, -95 + y0, 3, 2, '#4a3f31');

  // Bierkrug, den er poliert
  at(-8, -32, 17, 23, K); at(-7, -31, 15, 21, '#9fbdb8'); at(-5, -30, 3, 19, '#e2f2ee'); at(3, -30, 2, 19, '#7b9a95'); at(-7, -12, 15, 2, '#5f7d78');
  // Ärmel und Unterarme
  for (const s of [-1, 1]) {
    const m = (x: number, w: number) => (s < 0 ? -x - w : x);
    at(m(24, 13), -36, 13, 21, K); at(m(25, 11), -36, 11, 20, s < 0 ? shirt : shirtDark); at(m(25, 11), -19, 11, 3, shirtDeep);
    at(m(9, 24), -20, 24, 12, K); at(m(9, 23), -19, 23, 10, s < 0 ? skin : '#bf8059'); at(m(12, 18), -19, 18, 2, skinLight); at(m(9, 23), -11, 23, 2, skinDark);
    for (let i = 0; i < 4; i++) at(m(15 + i * 4, 1), -15 + (i % 2) * 2, 1, 1, '#8d8577');
  }
  // Anker auf dem Unterarm
  for (const [x, y, w, h] of [[22, -17, 1, 6], [20, -16, 5, 1], [19, -13, 1, 2], [25, -13, 1, 2], [20, -11, 5, 1]] as const) at(x, y, w, h, '#2f5670');
  // Hände; die rechte wischt mit dem Tuch
  at(-15, -25, 10, 15, K); at(-14, -24, 8, 13, skin); for (const y of [-21, -18, -15]) at(-14, y, 8, 1, skinDark);
  at(4 + wipe, -30, 14, 17, K); at(5 + wipe, -29, 12, 15, '#f3eee0'); at(5 + wipe, -18, 12, 1, '#b8443a'); at(13 + wipe, -29, 3, 15, '#cfc6b0');
  at(8 + wipe, -25, 10, 10, skin); for (const y of [-22, -19]) at(8 + wipe, y, 9, 1, skinDark);
}

/** Weicher Schatten unter einem Gegenstand, in zwei Stufen. */
function shadow(c: Ctx, cx: number, cy: number, r: number) {
  oval(c, cx, cy, r + 3, 3, 'rgba(8,4,6,0.2)');
  oval(c, cx, cy, r, 2, 'rgba(8,4,6,0.4)');
}

/** Theke von der Kante `bar` bis zum unteren Rand, mit Becher, Würfel und Bier. */
export function drawCounter(c: Ctx, W: number, H: number, bar: number, rise: number) {
  const cx = Math.floor(W / 2);
  planks(c, 0, bar, W, 13, 26);
  reflect(c, W, bar);
  box(c, 0, bar, W, 1, '#b07a4e');
  // Der Wirt steht direkt dahinter, dort fällt weniger Licht hin
  box(c, cx - 36, bar + 1, 72, 1, 'rgba(8,4,6,0.45)'); box(c, cx - 32, bar + 2, 64, 1, 'rgba(8,4,6,0.28)'); box(c, cx - 26, bar + 3, 52, 1, 'rgba(8,4,6,0.14)');
  box(c, 0, bar + 13, W, 1, '#c08a5a'); box(c, 0, bar + 14, W, 4, '#5a3a26'); box(c, 0, bar + 18, W, 3, '#1c100b');
  if (H > bar + 21) {
    planks(c, 0, bar + 21, W, H - bar - 21, -8);
    for (let x = cx % 31; x < W; x += 31) { box(c, x, bar + 21, 1, H, '#1c100b'); box(c, x + 1, bar + 21, 1, H, '#5a3a26'); }
  }
  box(c, 0, bar + 23, W, 1, '#f0d078'); box(c, 0, bar + 24, W, 1, '#a8812f'); box(c, 0, bar + 25, W, 2, 'rgba(0,0,0,0.4)');

  const floor = bar + 9;
  // Knobelbecher aus Leder und ein Würfel
  const left = cx - Math.min(58, cx - 5);
  shadow(c, left + 11, floor, 13);
  for (let i = 0; i < 19; i++) {
    const half = 6 + Math.floor((18 - i) / 7) * -1 + 2;
    box(c, left + 9 - half - 1, floor - i, half * 2 + 2, 1, K);
    box(c, left + 9 - half, floor - i, half * 2, 1, i === 2 || i === 16 ? '#e0b98a' : '#96592f');
    box(c, left + 9 - half + 1, floor - i, 2, 1, '#c98a55'); box(c, left + 9 + half - 3, floor - i, 3, 1, '#643819');
  }
  shadow(c, left + 27, floor + 1, 8);
  box(c, left + 21, floor - 7, 9, 9, K); box(c, left + 22, floor - 6, 7, 7, '#f7efdc'); box(c, left + 28, floor - 6, 1, 7, '#c9b78f'); box(c, left + 24, floor - 4, 3, 3, '#c0392b');
  // Pils auf dem Deckel mit Strichen
  const right = cx + Math.min(40, cx - 22);
  shadow(c, right + 10, floor + 1, 17);
  box(c, right - 4, floor, 25, 3, K); box(c, right - 3, floor, 23, 2, '#e6d7b0');
  for (const x of [16, 18]) box(c, right + x, floor, 1, 2, '#7a2a22');
  beer(c, right + 1, floor, 24, true, rise);
  // Das Licht fällt durchs Bier und leuchtet daneben auf dem Holz
  oval(c, right + 24, floor - 1, 6, 2, 'rgba(255,176,60,0.22)'); oval(c, right + 23, floor - 1, 3, 1, 'rgba(255,214,120,0.3)');
  // Auf breiten Schirmen steht daneben die Zapfanlage
  for (const x of [cx - 96, cx + 96]) {
    if (x < 20 || x > W - 20) continue;
    shadow(c, x + 1, floor, 11);
    box(c, x - 4, floor - 40, 9, 40, K); box(c, x - 3, floor - 39, 7, 39, '#c9a24a'); box(c, x - 2, floor - 39, 2, 39, '#f5dc92'); box(c, x + 3, floor - 39, 1, 39, '#7d5f22');
    box(c, x - 16, floor - 44, 33, 7, K); box(c, x - 15, floor - 43, 31, 5, '#c9a24a'); box(c, x - 15, floor - 43, 31, 1, '#f5dc92');
    for (const s of [-12, 10]) { box(c, x + s, floor - 38, 3, 7, '#a8812f'); box(c, x + s, floor - 55, 3, 12, '#241812'); box(c, x + s, floor - 55, 1, 12, '#7a4a2c'); }
  }
}
