import { defineConfig } from '@playwright/test';

const PORT = 5199;
/** Test-Server mit echtem Schema, damit der Online-Modus ohne Supabase prüfbar ist. */
const ONLINE_PORT = 5198;
/** Fertig gebaute App, nur sie startet ohne Internet. */
export const APP_PORT = 5200;
const APP_DIR = '../../node_modules/.schocken-e2e';

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  // Nutzt das installierte Edge, damit kein eigener Browser geladen werden muss.
  use: { actionTimeout: 5_000, baseURL: `http://localhost:${PORT}`, channel: 'msedge', viewport: { width: 375, height: 812 } },
  webServer: [
    {
      command: `npx vite build --outDir ${APP_DIR} --emptyOutDir && npx vite preview --outDir ${APP_DIR} --port ${APP_PORT} --strictPort`,
      port: APP_PORT, reuseExistingServer: false,
    },
    { command: `node ../server/scripts/dev.ts ${ONLINE_PORT}`, url: `http://127.0.0.1:${ONLINE_PORT}`, reuseExistingServer: false },
    {
      command: `npx vite --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false,
      env: { VITE_DEV_ONLINE: `http://127.0.0.1:${ONLINE_PORT}` },
    },
  ],
});
