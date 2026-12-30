import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import '@fontsource/jersey-15';
import './frames.css';
import './styles.css';
import './skins.css';
import { walnutTile } from './wood.ts';
import { startAudio } from './audio/audio.ts';
import { applySize, fitDots, loadSize } from './settings.ts';

applySize(loadSize());
fitDots();
startAudio();

document.documentElement.style.setProperty('--walnut', walnutTile());

// In der Store-App liegen alle Dateien schon auf dem Handy, dort braucht es das nicht.
if (import.meta.env.PROD && !('Capacitor' in window) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => { /* Dann eben nur mit Internet. */ });
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
