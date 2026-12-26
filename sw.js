/* Guarda la app en el dispositivo para que abra sin internet. Al cambiar algún archivo, subí el número de VERSION. */
const VERSION = 'mochi-2';
const ARCHIVOS = ['./', 'index.html', 'local.js', 'manifest.webmanifest', 'musica.mp3', 'fonts/instrument-sans.woff2', 'fonts/libre-caslon-display.woff2', 'icons/icono-180.png', 'icons/icono-192.png', 'icons/icono-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('mochi-') && x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
