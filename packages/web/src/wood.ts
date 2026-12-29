/** Walnuss in Pixeln, für Tischplatte, Theke und Regale. Rein aus der Position berechnet, ohne Zufall. */
const TONES = [[38, 22, 15], [48, 29, 19], [57, 35, 23], [66, 42, 28], [79, 52, 35]] as const;
export type Tone = readonly [number, number, number];

/** Länge, nach der sich die Maserung wiederholt. */
export const GRAIN = 96;
/** Höhe eines Bretts. */
export const PLANK = 16;

export function walnut(x: number, y: number): Tone {
  const plank = Math.floor(y / PLANK);
  const row = y - plank * PLANK;
  // Jedes Brett ist anders verschoben, sonst liefe die Maserung über die Fugen.
  const shift = (plank * 37) % GRAIN;
  const u = ((x + shift) / GRAIN) * Math.PI * 2;
  if (row === PLANK - 1 || (x + shift) % GRAIN === 0) return TONES[0];
  const flow = row + 2.2 * Math.sin(u + plank) + 1.1 * Math.sin(3 * u + plank * 2);
  const grain = Math.sin(flow * 1.25) + 0.7 * Math.sin(flow * 2.9 + 2 * Math.sin(2 * u)) + 0.25 * Math.sin(plank * 5);
  return TONES[grain < -0.9 ? 1 : grain < 0.45 ? 2 : grain < 1.15 ? 3 : 4];
}

/** Kachel für die Tischplatte im CSS. */
export function walnutTile(): string {
  const light = 12;
  const canvas = document.createElement('canvas');
  canvas.width = GRAIN;
  // So viele Bretter, dass die Verschiebung an der Kachelkante aufgeht, wären 96. Sechs reichen fürs Auge.
  canvas.height = PLANK * 6;
  const context = canvas.getContext('2d');
  if (!context) return 'none';
  const image = context.createImageData(canvas.width, canvas.height);
  for (let y = 0, i = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, i += 4) {
      const [r, g, b] = walnut(x, y);
      image.data.set([r + light, g + light * 0.7, b + light * 0.5, 255], i);
    }
  }
  context.putImageData(image, 0, 0);
  return `url(${canvas.toDataURL()})`;
}
