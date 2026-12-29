import { defineConfig } from '@playwright/test';

const PORT = 5199;

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  // Nutzt das installierte Edge, damit kein eigener Browser geladen werden muss.
  use: { actionTimeout: 5_000, baseURL: `http://localhost:${PORT}`, channel: 'msedge', viewport: { width: 375, height: 812 } },
  webServer: { command: `npx vite --port ${PORT} --strictPort`, port: PORT, reuseExistingServer: false },
});
