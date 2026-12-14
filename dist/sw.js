/* Service worker do Miri: guarda a casca do app para abrir sem internet. */
const VERSION = 'aabb8be219';
const CACHE = 'miri-' + VERSION;
const FILES = ["/","/assets/History-CXXvXBoz.js","/assets/Plan-CVgKdq2c.js","/assets/Settings-BAJJHQ-S.js","/assets/Study-BoYiKgSx.js","/assets/fredoka-latin-600-normal-C4zohCW5.woff2","/assets/fredoka-latin-600-normal-CcrEjrB4.woff","/assets/hub-CpZ4sMKe.js","/assets/index-DoQOjqKV.js","/assets/index-HRnvfQCi.css","/assets/nunito-latin-500-normal-B5klmw3Q.woff","/assets/nunito-latin-500-normal-EugFkASW.woff2","/assets/nunito-latin-700-normal-Dort48En.woff2","/assets/nunito-latin-700-normal-OcDqTBcA.woff","/assets/nunito-latin-800-normal-D-J0wlBY.woff","/assets/nunito-latin-800-normal-Dz8SOQK_.woff2","/doll/celebrating.png","/doll/gym.png","/doll/happy.png","/doll/nagging.png","/doll/proud.png","/doll/sad.png","/doll/sleepy.png","/doll/studying.png","/favicon.png","/icons/apple-touch-icon.png","/icons/icon-192.png","/icons/icon-512.png","/icons/maskable-512.png","/manifest.webmanifest"];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('miri-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase e afins vão direto para a rede
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => r).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && url.pathname.startsWith('/assets/')) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});

// Lembretes: o iOS 18.4+ entende Declarative Web Push sozinho. Este handler cobre o formato clássico.
self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (_) { data = { title: 'Miri', body: e.data && e.data.text() }; }
  const n = data.notification || data;
  e.waitUntil(self.registration.showNotification(n.title || 'Miri', {
    body: n.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: n.navigate || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => {
    for (const c of cs) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
