/* Guarda la app en el dispositivo para que abra sin internet. Al cambiar algún archivo, subí el número de VERSION.
   Los sonidos van aparte para no bajarlos de nuevo con cada cambio: si cambia alguno, subí SONIDOS. */
const VERSION = 'mochi-4', SONIDOS = 'mochi-sonidos-1';
const ARCHIVOS = ['./', 'index.html', 'local.js', 'avisos.js', 'manifest.webmanifest', 'fonts/instrument-sans.woff2', 'fonts/libre-caslon-display.woff2', 'icons/icono-180.png', 'icons/icono-192.png', 'icons/icono-512.png'];
const AUDIO = ['musica.mp3', ...['olas', 'lluvia', 'tormenta', 'arroyo', 'viento', 'pajaros', 'fogata', 'noche'].map(n => `sonidos/${n}.mp3`)];
const bajarAudio = async () => { const c = await caches.open(SONIDOS); for (const a of AUDIO) if (!(await c.match(a))) await c.add(a).catch(() => {}); };
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('mochi-') && x !== VERSION && x !== SONIDOS).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
/* la app avisa cuando abre: ahí se completan los sonidos que falten */
self.addEventListener('message', e => { if (e.data === 'sonidos') e.waitUntil(bajarAudio()); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const audio = e.request.url.endsWith('.mp3');
  e.respondWith((async () => {
    const c = await caches.open(audio ? SONIDOS : VERSION), h = await c.match(e.request, { ignoreSearch: true });
    if (h) return h;
    if (e.request.mode === 'navigate') { const i = await c.match('index.html'); if (i) return i; }
    const r = await fetch(e.request);
    if (audio && r.status === 200) c.put(e.request, r.clone()).catch(() => {});
    return r;
  })());
});

/* avisos: llegan cifrados y se abren acá, con la clave guardada en el aparato. El iPhone exige mostrar siempre algo. */
const claveAvisos = () => new Promise(ok => { const r = indexedDB.open('mochi-avisos', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onerror = () => ok(null); r.onsuccess = () => { const g = r.result.transaction('kv').objectStore('kv').get('clave'); g.onsuccess = () => { ok(g.result); r.result.close(); }; g.onerror = () => ok(null); }; });
const de64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
self.addEventListener('push', e => e.waitUntil((async () => {
  let t = 'Mochi', b = 'Tenés algo agendado. Abrime para verlo.', tag = 'mochi';
  try {
    const d = e.data.json();
    if (d.event === 'subscription_expiring') b = 'Hace mucho que no me abrís. Abrime así te sigo avisando.';
    else {
      tag = d.message.topic;
      const [iv, x] = d.message.message.split('.').map(de64), o = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await claveAvisos(), x)));
      t = o.t; b = o.b;
    }
  } catch {}
  await self.registration.showNotification(t, { body: b, tag, icon: 'icons/icono-192.png', badge: 'icons/icono-192.png', lang: 'es-AR' });
})()));
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l[0] ? l[0].focus() : self.clients.openWindow('./'))); });
