// La beta se ha publicado en /entrenos/: este service worker se elimina a sí mismo.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.includes('beta')).map(k => caches.delete(k)))).then(() => self.registration.unregister())); });
