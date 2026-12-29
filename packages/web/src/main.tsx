import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import '@fontsource/jersey-15';
import './styles.css';
import './skins.css';
import { walnutTile } from './wood.ts';

document.documentElement.style.setProperty('--walnut', walnutTile());

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
