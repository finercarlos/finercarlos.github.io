/* Tarjeta sin conexión.
   Guarda la tarjeta en el móvil la primera vez que se abre. Después:
   - con internet: siempre la versión más reciente (y la guarda);
   - sin internet o muy lenta: la copia guardada, al instante. */
const CACHE = "card-v10";
const FILES = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "config.js",
  "i18n.js",
  "manifest.webmanifest",
  "vendor/qrcode-generator-1.4.4.js",
  "assets/foto.jpg",
  "assets/favicon.svg",
  "assets/apple-touch-icon.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/fonts/inter-latin-wght-normal.woff2",
  "assets/fonts/inter-latin-ext-wght-normal.woff2",
  "cv/carlos-caballero-cv-en.webp",
  "cv/carlos-caballero-cv-es.webp",
  "cv/carlos-caballero-cv-fr.webp"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("card-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const fromNet = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    // si la red tarda más de 2,5 s, se enseña la copia guardada
    const timeout = new Promise((r) => setTimeout(r, 2500));
    try {
      const res = await Promise.race([fromNet, timeout]);
      if (res) return res;
    } catch { /* sin conexión */ }
    const cached = await cache.match(req, { ignoreSearch: true }) ||
      (req.mode === "navigate" ? await cache.match("./") : undefined);
    if (cached) { fromNet.catch(() => {}); return cached; }
    return fromNet;
  })());
});
