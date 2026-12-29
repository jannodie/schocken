// Offline-Start. vite.config.ts setzt beim Bauen Version und Dateiliste ein.
// Eine neue Version übernimmt erst, wenn die App ganz geschlossen war. So mischen sich nie zwei Stände.
const CACHE = 'schocken-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('schocken-') && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  // Alles Fremde, vor allem der Spielserver, geht immer direkt ins Netz.
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  const file = event.request.mode === 'navigate' ? '/' : url.pathname;
  if (!FILES.includes(file)) return;
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(file)) ?? fetch(event.request)));
});
