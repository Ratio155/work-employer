// Keeps a copy of the app on this device so it opens without internet.
const CACHE = 'worktrack-v2';
const FIREBASE = 'https://www.gstatic.com/firebasejs/11.6.1/';
const SCRIPTS = [
  'https://cdn.tailwindcss.com/',
  'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
];
const MODULES = ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map((f) => FIREBASE + f);
const LIBRARY_HOSTS = ['cdn.tailwindcss.com', 'unpkg.com', 'cdnjs.cloudflare.com', 'www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

async function save(cache, url, mode) {
  const res = await fetch(url, { mode });
  if (res.ok || res.type === 'opaque') await cache.put(url, res);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all([
      save(cache, self.registration.scope, 'same-origin'),
      save(cache, `${self.registration.scope}hub.js?v=2`, 'same-origin'),
      ...SCRIPTS.map((url) => save(cache, url, 'no-cors')),
      ...MODULES.map((url) => save(cache, url, 'cors'))
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // The app page: newest version when online, saved copy when not
  // Only the app itself is saved for offline use, not the owner or terms pages
  const scope = new URL(self.registration.scope).pathname;
  const isApp = url.pathname === scope || url.pathname === `${scope}index.html`;
  if (request.mode === 'navigate' && url.origin === self.location.origin && isApp) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(request, { cache: 'no-cache' });
        if (res.ok) await cache.put(self.registration.scope, res.clone());
        return res;
      } catch {
        return (await cache.match(self.registration.scope)) || Response.error();
      }
    })());
    return;
  }

  // The messages file: newest when online, saved copy when not
  if (url.origin === self.location.origin && url.pathname === `${scope}hub.js`) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(request, { cache: 'no-cache' });
        if (res.ok) await cache.put(request.url, res.clone());
        return res;
      } catch {
        return (await cache.match(request.url)) || Response.error();
      }
    })());
    return;
  }

  // Libraries: saved copy first. Database and sign-in requests are never touched.
  if (!LIBRARY_HOSTS.includes(url.hostname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.url);
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok || res.type === 'opaque') await cache.put(request.url, res.clone());
    return res;
  })());
});
