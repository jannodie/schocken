import { defineConfig } from 'vitest/config';

// Packt den Spielserver samt Engine in eine Datei, die Supabase ohne unsere Pakete ausführen kann.
export default defineConfig({
  build: {
    ssr: 'src/index.ts',
    outDir: '../../supabase/functions/play',
    emptyOutDir: false,
    minify: false,
    rollupOptions: { output: { entryFileNames: 'server.gen.js' } },
  },
  ssr: { noExternal: true, target: 'webworker' },
  test: { include: ['tests/**/*.test.ts'] },
});
