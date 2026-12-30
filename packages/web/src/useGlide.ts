import { useLayoutEffect, useRef } from 'react';

/**
 * Lässt die Würfel, die beiseiteliegen, an ihren neuen Platz rutschen statt zu springen.
 * Merkt sich nach jedem Zeichnen, wo jeder Würfel lag. `owner` ist der Spieler, dem sie gehören.
 */
export function useGlide(owner: string) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<{ owner: string; spots: Map<string, DOMRect> }>({ owner, spots: new Map() });
  useLayoutEffect(() => {
    const spots = new Map<string, DOMRect>();
    const before = last.current.owner === owner ? last.current.spots : null;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const slot of ref.current?.querySelectorAll<HTMLElement>('[data-die]') ?? []) {
      const id = slot.dataset.die!;
      // Eine Bewegung, die noch läuft, geht von der Stelle weiter, an der der Würfel gerade ist.
      const running = slot.getAnimations().filter((a) => a.id === 'glide');
      const seen = running.length ? slot.getBoundingClientRect() : before?.get(id);
      const parked = slot.classList.contains('was-aside');
      for (const animation of running) animation.cancel();
      const resting = slot.getBoundingClientRect();
      spots.set(id, resting);
      if (!seen || !parked || still) continue;
      const dx = seen.left + seen.width / 2 - resting.left - resting.width / 2, dy = seen.top - resting.top;
      if (Math.abs(dx) < 2) continue;
      slot.animate([
        { transform: `translate(${dx}px, ${dy}px)`, easing: 'cubic-bezier(0.4, 0, 0.4, 1)' },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 14}px) scale(1.06)`, offset: 0.5, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
        { transform: 'none' },
      ], { id: 'glide', duration: 460 });
    }
    last.current = { owner, spots };
  });
  return ref;
}
