import { defineConfig } from '@playwright/test';

const PORT = 5199;
/** Test-Server mit echtem Schema, damit der Online-Modus ohne Supabase prüfbar ist. */
const ONLINE_PORT = 5198;

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  // Nutzt das installierte Edge, damit kein eigener Browser geladen werden muss.
  use: { actionTimeout: 5_000, baseURL: `http://localhost:${PORT}`, channel: 'msedge', viewport: { width: 375, height: 812 } },
  webServer: [
    { command: `node ../server/scripts/dev.ts ${ONLINE_PORT}`, url: `http://127.0.0.1:${ONLINE_PORT}`, reuseExistingServer: false },
    {
      command: `npx vite --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false,
      env: { VITE_DEV_ONLINE: `http://127.0.0.1:${ONLINE_PORT}` },
    },
  ],
});
