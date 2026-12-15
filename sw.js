/* 3EAS service worker: makes the installed app open fast and survive a dead signal, without ever going stale.
   - Pages, JSON (ticker, feed, posts, catalog) and scripts: network first, cached copy only when offline.
   - Images and fonts: served from cache, refreshed in the background (stale-while-revalidate).
   - Audio / video (and any range request): never touched, straight to the network.
   - Other hosts (Stripe, Workers, YouTube...) are never touched, except Google Fonts.
   To retire it: replace this file with one that calls self.registration.unregister(). */
const V = 'v1', PAGES = '3eas-pages-' + V, ASSETS = '3eas-assets-' + V, MAX_ASSETS = 160;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(PAGES).then(c => c.addAll(['/', '/manifest.webmanifest'])).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('3eas-') && !k.endsWith(V)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const MEDIA = /\.(mp3|mp4|m4a|webm|wav|flac|ogg|aac|mov)(\?|$)/i;
const ASSET = /\.(png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|otf)(\?|$)/i;

async function trim(cache) {
  const ks = await cache.keys();
  for (let i = 0; i < ks.length - MAX_ASSETS; i++) await cache.delete(ks[i]);
}
async function networkFirst(req) {
  const c = await caches.open(PAGES);
  try {
    const r = await fetch(req);
    if (r.ok && r.type === 'basic' && !r.redirected) c.put(req, r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(req, { ignoreSearch: req.mode === 'navigate' }) || (req.mode === 'navigate' && await c.match('/'));
    if (hit) return hit;
    throw err;
  }
}
async function staleWhileRevalidate(e, req) {
  const c = await caches.open(ASSETS), hit = await c.match(req);
  const net = fetch(req).then(r => {
    if (r.ok || r.type === 'opaque') { c.put(req, r.clone()).then(() => trim(c)).catch(() => {}); }
    return r;
  });
  if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
  return net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const u = new URL(req.url);
  const fonts = u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';
  if (u.origin !== location.origin && !fonts) return;
  if (MEDIA.test(u.pathname) || req.destination === 'audio' || req.destination === 'video') return;
  if (fonts || ASSET.test(u.pathname)) { e.respondWith(staleWhileRevalidate(e, req)); return; }
  e.respondWith(networkFirst(req));
});
