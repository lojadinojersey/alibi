/* Guarda o jogo inteiro no aparelho. Ao alterar qualquer arquivo, aumente a versão. */
const CACHE = 'sem-alibi-v4';
const FILES = ['./', 'index.html', 'styles.css', 'words.js', 'engine.js', 'art.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('sem-alibi-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// A cada abertura o app pede uma conferência: se faltar algum arquivo, baixa de novo.
self.addEventListener('message', e => { if (e.data === 'conferir') e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(async f => await c.match(f) || c.add(f).catch(() => {}))))); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c =>
    await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; })));
});
