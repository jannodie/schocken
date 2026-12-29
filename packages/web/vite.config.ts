import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Schreibt nach dem Bauen `sw.js` mit allen Dateien, damit die App ohne Internet startet. */
function offline(): Plugin {
  let out = '';
  return {
    name: 'schocken-offline',
    apply: 'build',
    configResolved(config) { out = resolve(config.root, config.build.outDir); },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name)).sort();
      const hash = createHash('sha256');
      for (const file of files) hash.update(readFileSync(file));
      const urls = files.map((f) => `/${f.slice(out.length + 1).replaceAll('\\', '/')}`).map((u) => (u === '/index.html' ? '/' : u));
      const source = readFileSync(new URL('src/sw.js', import.meta.url), 'utf8');
      hash.update(source);
      writeFileSync(join(out, 'sw.js'), source.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(urls)));
    },
  };
}

export default defineConfig({
  plugins: [react(), offline()],
  test: { include: ['tests/**/*.test.ts'] },
});
