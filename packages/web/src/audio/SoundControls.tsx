import type { CSSProperties } from 'react';
import { play, setVolume, useVolume, VOLUME_MAX } from './audio.ts';

/** Schaltet allen Ton ab und wieder an. */
export function MuteButton({ className = '' }: { className?: string }) {
  const { muted } = useVolume();
  return (
    <button className={`speaker ${className}`} aria-pressed={muted} aria-label="Stumm" title={muted ? 'Ton einschalten' : 'Ton ausschalten'} onClick={() => setVolume({ muted: !muted })}>
      <svg viewBox="0 0 13 11" shapeRendering="crispEdges" aria-hidden="true">
        <path fill="currentColor" d="M0 4h2V3h1V2h1V1h1V0h1v11H5v-1H4V9H3V8H2V7H0z" />
        {muted
          ? <path fill="var(--red-soft)" d="M8 3h1v1h1v1h1V4h1V3h1v1h-1v1h-1v1h1v1h1v1h-1V7h-1V6h-1v1H9v1H8V7h1V6h1V5H9V4H8z" />
          : <path fill="var(--brass)" d="M8 3h1v5H8zM10 1h1v1h1v2h1v3h-1v2h-1v1h-1V9h1V7h1V4h-1V2h-1z" />}
      </svg>
    </button>
  );
}

/** Stumm-Knopf und zwei Regler im Menü. */
export function SoundControls() {
  const volume = useVolume();
  const slider = (key: 'music' | 'effects', label: string) => (
    <label className="volume" key={key}>
      <span>{label}</span>
      <input type="range" min="0" max={VOLUME_MAX} step="1" value={volume[key]} style={{ '--v': `${(volume[key] / VOLUME_MAX) * 100}%` } as CSSProperties}
        aria-valuetext={volume[key] === 0 ? 'aus' : `${volume[key] * 10} Prozent`}
        // Wer am Regler zieht, will etwas hören: Das hebt „Stumm“ auf.
        onChange={(e) => { setVolume({ [key]: Number(e.target.value), muted: false }); if (key === 'effects') play('chip'); }} />
    </label>
  );
  return (
    <div className={volume.muted ? 'sound is-muted' : 'sound'} role="group" aria-label="Ton">
      <MuteButton />
      <div>{slider('music', 'Musik')}{slider('effects', 'Effekte')}</div>
    </div>
  );
}
