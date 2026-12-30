/**
 * Licht für die Kneipe im Hauptmenü: Lichtkegel, Schatten und Farbstimmung. Alles in wenigen Stufen
 * und mit Punktraster statt weicher Verläufe, damit es zur Pixelgrafik passt.
 */
type Ctx = CanvasRenderingContext2D;

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Legt eine Farbe über das Bild. `strength` sagt für jeden Bildpunkt von 0 bis 1, wie stark. */
export function tint(c: Ctx, [x0, y0, w, h]: readonly [number, number, number, number], color: readonly [number, number, number], max: number, strength: (x: number, y: number) => number, mode: GlobalCompositeOperation = 'source-over', steps = 8) {
  if (w <= 0 || h <= 0) return;
  const layer = document.createElement('canvas');
  layer.width = w; layer.height = h;
  const l = layer.getContext('2d')!;
  const image = l.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const level = Math.floor(clamp(strength(x + x0, y + y0)) * steps + (BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) / 16) / steps;
    image.data.set([...color, Math.round(Math.min(1, level) * max * 255)], i);
  }
  l.putImageData(image, 0, 0);
  c.save();
  c.globalCompositeOperation = mode;
  c.drawImage(layer, x0, y0);
  c.restore();
}

/** Wo die Lampen hängen, von der Mitte nach außen. */
export function lampSpots(W: number): number[] {
  const cx = Math.floor(W / 2), spots: number[] = [];
  for (let x = Math.min(46, cx - 14); x < cx; x += 92) spots.push(cx - x, cx + x);
  return spots;
}

/** Helligkeit im Lichtkegel der Lampen, deren Birnen auf Höhe `y0` sitzen. */
function beams(spots: readonly number[], y0: number, reach: number) {
  return (x: number, y: number) => {
    const down = y - y0;
    let sum = 0;
    for (const at of spots) {
      const side = Math.abs(x - at);
      if (down >= 0) sum += clamp(1.15 - side / (6 + down * 0.5)) * clamp(1 - down / reach) ** 0.8;
      sum += 0.7 * clamp(1 - Math.hypot(side, down * 1.3) / 20) ** 2;
    }
    return sum;
  };
}

/** Licht und Schatten, die über der fertigen Szene liegen. Ändert sich nur mit der Größe des Fensters. */
export function lightLayers(W: number, H: number, bar: number, lampY: number) {
  const make = (draw: (c: Ctx) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    draw(canvas.getContext('2d')!);
    return canvas;
  };
  const all = [0, 0, W, H] as const;
  const cx = W / 2, spots = lampSpots(W);
  const beam = beams(spots, lampY + 9, bar - lampY + 6);
  return {
    // Dunkle Ecken mit kühlerem Ton, damit das Lampenlicht warm wirkt
    shade: make((c) => {
      tint(c, all, [34, 18, 26], 0.5, (x, y) => {
        const edge = Math.hypot((x - cx) / Math.max(cx, 90), (y - bar * 0.62) / (H * 0.62));
        return clamp((edge - 0.55) * 1.1) - beam(x, y) * 0.5;
      });
    }),
    glow: make((c) => {
      tint(c, all, [255, 170, 78], 0.36, beam);
      // Ein Hauch Bernstein über allem, wie Licht durch Whisky
      tint(c, all, [255, 140, 50], 0.055, () => 1);
      // Lichtflecken auf dem Tresen
      tint(c, [0, bar + 1, W, 12], [255, 206, 130], 0.34, (x, y) => spots.reduce((sum, at) => sum + clamp(1 - Math.hypot((x - at) / 26, (y - bar - 6) / 7)), 0));
    }),
  };
}

/** Spiegelung auf dem polierten Tresen: die Zeilen über der Kante, gestaucht und nach vorn blasser. */
export function reflect(c: Ctx, W: number, bar: number) {
  c.save();
  for (let i = 0; i < 11; i++) {
    c.globalAlpha = 0.26 * (1 - i / 11);
    c.drawImage(c.canvas, 0, bar - 1 - Math.round(i * 2.2), W, 1, (i % 3) - 1, bar + 1 + i, W, 1);
  }
  c.restore();
}

/** Staub, der langsam durch die Lichtkegel treibt. */
export function drawDust(c: Ctx, W: number, bar: number, lampY: number, frame: number) {
  const span = bar - lampY - 24;
  if (span <= 0) return;
  lampSpots(W).forEach((at, n) => {
    for (let i = 0; i < 4; i++) {
      const fall = (frame * 0.22 + i * span * 0.27 + n * 13) % span;
      const x = at + Math.sin(frame * 0.03 + i * 2.1 + n) * (4 + fall * 0.3);
      c.fillStyle = `rgba(255,226,160,${(0.4 * Math.sin((fall / span) * Math.PI)).toFixed(2)})`;
      c.fillRect(Math.round(x), Math.round(lampY + 14 + fall), 1, 1);
    }
  });
}
