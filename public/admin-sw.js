/* Stoph Shop — admin service worker. Registered only from /admin, scope /admin/.
 *
 * SECURITY CONTRACT (tests/phase4.test.js runs this file and checks it):
 *  - It never stores API responses, orders, customers, auth/session data or anything from Supabase (any cross-origin request is ignored).
 *  - It stores ONLY: the static offline page + brand icons, and same-origin files under /assets/ and /brand/ (public build files).
 *  - Page navigations are never cached: the network answers, and only if the network is unreachable the offline page is shown.
 *  - It does not touch non-GET requests, requests with an Authorization header, or anything else: the browser handles them normally.
 */
const CACHE = 'stoph-admin-static-v1';
const OFFLINE_URL = '/admin-offline.html';
const PRECACHE = [OFFLINE_URL, '/brand/icon-192.png'];

self.addEventListener('install', (event) => {
  // No skipWaiting here: an update waits until the admin chooses "Update now", so a session is never interrupted.
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('stoph-admin-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'CLEAR_CACHES') event.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('stoph-admin-')).map((k) => caches.delete(k)))));
});

function isStaticPath(p) { return p.startsWith('/assets/') || p.startsWith('/brand/'); }

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('authorization')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // Supabase API, Storage, Auth, fonts...: never touched

  if (req.mode === 'navigate') {
    if (!url.pathname.startsWith('/admin')) return;
    event.respondWith(fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()));
    return;
  }

  if (isStaticPath(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); event.waitUntil(caches.open(CACHE).then((c) => c.put(req, copy))); }
      return res;
    })());
  }
});
