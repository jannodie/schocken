import { useEffect, useRef } from 'react';
import { drawDust, lightLayers } from './barLight.ts';
import { drawCounter, drawKeeper, drawLamps, drawWall } from './barScene.ts';

const FRAME_MS = 140;
const WIPE = [0, 1, 2, 2, 1, 0, -1, -1];
/** Höhe von Lampen bis Theke, für die die Szene gezeichnet ist. */
const SCENE_H = 178;
const SCENE_W = 118;

/** Hintergrund des Hauptmenüs. Die Theke beginnt knapp über den Knöpfen (`.actions`). */
export function BarScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const home = canvas?.parentElement;
    const actions = home?.querySelector<HTMLElement>('.actions');
    const context = canvas?.getContext('2d');
    if (!canvas || !home || !actions || !context) return;
    // Wand und Lampen ändern sich nicht, deshalb liegen sie auf einer eigenen Leinwand.
    const wall = document.createElement('canvas');
    let bar = 0;
    let lampY = 0;
    let light: ReturnType<typeof lightLayers> | undefined;
    const still = matchMedia('(prefers-reduced-motion: reduce)');

    const paint = () => {
      const frame = still.matches ? 0 : Math.floor(performance.now() / FRAME_MS);
      const cx = Math.floor(canvas.width / 2);
      context.drawImage(wall, 0, 0);
      // Er wischt eine Weile, dann schaut er einen Moment nur.
      const busy = frame % 64 < 44;
      drawKeeper(context, cx, bar, {
        wipe: busy ? WIPE[frame % WIPE.length]! : 0, blink: frame % 34 === 33, breath: frame % 22 < 11 ? 0 : 1,
      });
      drawCounter(context, canvas.width, canvas.height, bar, Math.floor(frame / 2));
      if (!light) return;
      context.globalCompositeOperation = 'multiply';
      context.drawImage(light.shade, 0, 0);
      context.globalCompositeOperation = 'screen';
      context.drawImage(light.glow, 0, 0);
      context.globalCompositeOperation = 'source-over';
      drawDust(context, canvas.width, bar, lampY, frame);
    };
    const layout = () => {
      const { width, height } = home.getBoundingClientRect();
      const counter = actions.getBoundingClientRect().top - home.getBoundingClientRect().top;
      if (width === 0) return;
      const pixel = Math.max(1.5, Math.floor(Math.min(counter / SCENE_H, width / SCENE_W) * 2) / 2);
      canvas.width = wall.width = Math.ceil(width / pixel);
      canvas.height = wall.height = Math.ceil(height / pixel);
      canvas.style.width = `${canvas.width * pixel}px`;
      home.style.setProperty('--px', `${pixel}px`);
      bar = Math.floor(counter / pixel) - 20;
      const back = wall.getContext('2d')!;
      drawWall(back, wall.width, bar);
      lampY = Math.round(bar * 0.24);
      drawLamps(back, wall.width, lampY);
      light = lightLayers(wall.width, wall.height, bar, lampY);
      paint();
    };
    const observer = new ResizeObserver(layout);
    observer.observe(home);
    observer.observe(actions);
    layout();
    const timer = setInterval(() => { if (!document.hidden && !still.matches) paint(); }, FRAME_MS);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, []);
  return <canvas ref={ref} className="bar-scene" role="img" aria-label="Der Wirt steht hinter der Theke und poliert einen Bierkrug" />;
}
