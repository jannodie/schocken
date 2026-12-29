import { useEffect, useRef } from 'react';

const FRAME_MS = 90;
/** Drei dunkle Grüntöne; der Kontrast bleibt klein, damit Schrift darüber lesbar ist. */
const COLORS = [[14, 36, 29], [19, 49, 39], [27, 66, 52]] as const;

/** Langsam wirbelnder Pixel-Hintergrund. Steht still, wenn weniger Bewegung gewünscht ist. */
export function Backdrop() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    let image: ImageData;

    const resize = () => {
      // Höchstens rund 160 Bildpunkte breit, das hält auch alte Handys kühl.
      const pixel = Math.max(6, Math.ceil(innerWidth / 160));
      element.width = Math.ceil(innerWidth / pixel);
      element.height = Math.ceil(innerHeight / pixel);
      image = context.createImageData(element.width, element.height);
    };
    const draw = (time: number) => {
      const { width, height, data } = image;
      const scale = 5 / Math.max(width, height);
      for (let y = 0, i = 0; y < height; y++) {
        for (let x = 0; x < width; x++, i += 4) {
          let u = (x - width / 2) * scale;
          let v = (y - height / 2) * scale;
          const turn = 2.4 * Math.exp(-0.35 * (u * u + v * v)) + time * 0.05;
          const c = Math.cos(turn), s = Math.sin(turn);
          [u, v] = [u * c - v * s, u * s + v * c];
          u += Math.sin(v * 1.7 + time * 0.21);
          v += Math.sin(u * 1.5 - time * 0.17);
          const wave = Math.sin(u * 1.9) + Math.sin(v * 2.1 + u);
          const color = COLORS[wave < -0.35 ? 0 : wave < 0.75 ? 1 : 2]!;
          data[i] = color[0]; data[i + 1] = color[1]; data[i + 2] = color[2]; data[i + 3] = 255;
        }
      }
      context.putImageData(image, 0, 0);
    };

    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    const paint = () => draw(still.matches ? 0 : (performance.now() - start) / 1000);
    const onResize = () => { resize(); paint(); };
    onResize();
    const timer = setInterval(() => { if (!document.hidden && !still.matches) paint(); }, FRAME_MS);
    addEventListener('resize', onResize);
    return () => { clearInterval(timer); removeEventListener('resize', onResize); };
  }, []);
  return <canvas ref={canvas} className="backdrop" aria-hidden="true" />;
}
