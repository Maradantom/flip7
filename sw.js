// Réseau d'abord : dès qu'une nouvelle version est poussée sur GitHub, elle s'affiche.
// Le cache ne sert que hors connexion (ou si le réseau met plus de 4 s à répondre).
const CACHE = 'flip7-v3';
const FILES = ['./', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  // On ne touche qu'aux caches de Flip 7 : les autres sites du même domaine gardent les leurs.
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('flip7-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const url = new URL(r.url);
  if (url.origin === location.origin) e.respondWith(networkFirst(r, e));
  else if (url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com')) e.respondWith(cacheFirst(r));
});

async function networkFirst(r, e) {
  const c = await caches.open(CACHE);
  const net = fetch(r.url, { cache: 'no-cache' }).then(async res => {
    if (res.ok) await c.put(r.url, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise(ok => setTimeout(async () => { const m = await c.match(r.url, { ignoreSearch: true }); if (m) ok(m); }, 4000));
  try { return await Promise.race([net, slow]); }
  catch (_) { return (await c.match(r.url, { ignoreSearch: true })) || (await c.match('./')) || Response.error(); }
}

async function cacheFirst(r) {
  const c = await caches.open(CACHE);
  const m = await c.match(r);
  if (m) return m;
  const res = await fetch(r);
  if (res.ok || res.type === 'opaque') c.put(r, res.clone());
  return res;
}
