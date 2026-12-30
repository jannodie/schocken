// Zeichnet das App-Icon: drei Einsen, also Schock aus. Im Browser-Tab und in der Web-App frei auf durchsichtigem Grund,
// auf dem iPhone, als rundes Android-Icon und in den Store-Projekten auf Walnuss. Aufruf: npm run icons
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { walnut } from '../src/wood.ts';

type Rgb = readonly [number, number, number];
const EDGE: Rgb = [190, 160, 104], BODY: Rgb = [246, 239, 221], LIGHT: Rgb = [255, 252, 243], RED: Rgb = [192, 57, 43], DARK: Rgb = [24, 13, 9];
const DIE = 12;
/** Linke obere Ecken der drei Würfel und Größe des ganzen Logos in Punkten. */
const DICE = [[7, 0], [0, 13], [14, 13]] as const;
const LOGO = { width: 26, height: 25 };

/** Farbe eines Bildpunkts im Würfel, oder null daneben. */
function die(x: number, y: number): Rgb | null {
  if (x < 0 || y < 0 || x >= DIE || y >= DIE) return null;
  const fromEdge = (v: number) => Math.min(v, DIE - 1 - v);
  if (fromEdge(x) + fromEdge(y) < 1) return null;
  if (Math.abs(x - 5.5) + Math.abs(y - 5.5) <= 3) return RED;
  if (y >= DIE - 2 || fromEdge(x) === 0 || y === 0) return EDGE;
  return x === 1 || y === 1 ? LIGHT : BODY;
}
function logo(x: number, y: number): Rgb | null {
  for (const [left, top] of DICE) { const color = die(x - left, y - top); if (color) return color; }
  return null;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  let crc = ~0;
  for (const byte of body) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); }
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(~crc >>> 0, body.length + 4);
  return out;
}

/**
 * Zeichnet auf `n` Punkte in der kürzeren Seite. Grund ist Walnuss, dunkel oder
 * durchsichtig ('clear', dann mit Alphakanal und ohne Schatten).
 */
function draw(file: string, width: number, height: number, n: number, background: 'wood' | 'dark' | 'clear' = 'wood') {
  const wood = background === 'wood';
  const channels = background === 'clear' ? 4 : 3;
  const pixel = Math.min(width, height) / n;
  const left = Math.floor((width / pixel - LOGO.width) / 2), top = Math.floor((height / pixel - LOGO.height) / 2);
  const raw = Buffer.alloc(height * (width * channels + 1));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const px = Math.floor(x / pixel), py = Math.floor(y / pixel);
    const [r, g, b] = walnut(px, py);
    const ground: Rgb = wood ? [r + 22, g + 15, b + 11] : [12, 7, 5];
    const die = logo(px - left, py - top);
    const color = channels === 4
      ? (die ? [...die, 255] : [0, 0, 0, 0])
      : die ?? (wood && logo(px - left - 1, py - top - 1) ? DARK : ground);
    raw.set(color, y * (width * channels + 1) + 1 + x * channels);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, channels === 4 ? 6 : 2, 0, 0, 0], 8);
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const web = fileURLToPath(new URL('../public/', import.meta.url));
// iPhone und Android füllen Durchsichtiges selbst aus, dort bleibt das Walnussholz
draw(`${web}icon-180.png`, 180, 180, 36);
draw(`${web}icon-192.png`, 192, 192, 28, 'clear');
draw(`${web}icon-512.png`, 512, 512, 28, 'clear');
// Android schneidet dieses rund zu, deshalb mehr Rand
draw(`${web}icon-rund.png`, 480, 480, 48);

// Platzhalter in den Store-Projekten ersetzen, Größe wie vorgefunden
const mobile = fileURLToPath(new URL('../../mobile/', import.meta.url));
for (const file of globSync(['ios/App/App/Assets.xcassets/**/*.png', 'android/app/src/main/res/**/{ic_launcher*,splash}.png'], { cwd: mobile })) {
  const old = readFileSync(mobile + file);
  const width = old.readUInt32BE(16), height = old.readUInt32BE(20);
  // Android schneidet vom Vordergrund des Icons ringsum ein Drittel ab
  if (file.includes('splash')) draw(mobile + file, width, height, 100, 'dark');
  else draw(mobile + file, width, height, file.includes('foreground') ? 60 : 32);
}
