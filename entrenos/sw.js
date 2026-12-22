const CACHE = 'entrenos-v21';
const ASSETS = ['./', 'index.html', 'app.js?v=21', 'parser.js?v=21', 'gym-parser.js?v=21', 'manifest.json', 'fonts/inter-var.woff2', 'vendor/anthropic-sdk-1.7.0.mjs', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
// Las otras apps de finercarlos.github.io comparten caché: solo se borran las versiones viejas de esta
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('entrenos-') && k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
// Red primero sin caché HTTP (para recibir siempre la última versión); caché si no hay conexión
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(fetch(req.url, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(req, cp))); } return r; }).catch(() => caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true }))));
});
