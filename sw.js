// Garde l'application sur la tablette pour qu'elle marche sans internet.
const VERSION = 'diner-v18';
const FICHIERS = ['./', 'index.html', 'style.css', 'stockage.js', 'sauvegarde.js', 'app.js', 'passage.js', 'lecture.js', 'direct.js', 'montage.js', 'coupes.js', 'camera.js', 'lutin.js', 'lutin3d.js', 'cartes-notes.pdf', 'voix.js', 'emission.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(async c => {
    const voix = Object.values(await (await fetch('voix.json', { cache: 'reload' })).json());
    await c.addAll([...FICHIERS, 'voix.json', ...voix].map(u => new Request(u, { cache: 'reload' })));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(noms => Promise.all(noms.filter(n => n !== VERSION).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  // La copie de la tablette d'abord (rien à attendre au chalet), mise à jour en arrière-plan.
  const reseau = caches.open(VERSION).then(async cache => {
    const r = await fetch(e.request);
    if (r.status === 200) await cache.put(e.request, r.clone());
    return r;
  });
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(copie => copie || reseau));
  e.waitUntil(reseau.catch(() => {}));
});
