/* Avisos con la app cerrada.
   Una app web no puede programar avisos por su cuenta: un servidor tiene que mandarlos a la hora justa.
   Usa ntfy.sh (gratuito, código abierto, sin cuenta). El texto sale cifrado de este aparato y la clave no sale nunca:
   ntfy ve a qué hora hay un aviso, no qué dice. Cada aviso va a un canal propio al azar; para cancelarlo,
   el aparato deja de escuchar ese canal. ntfy guarda avisos hasta 3 días, por eso se renuevan al abrir la app. */
(() => {
  const NTFY = 'https://ntfy.sh', HORAS = 71, MAX = 45;
  const sirve = 'serviceWorker' in navigator && 'PushManager' in self && 'Notification' in self && !!self.crypto?.subtle;
  const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const de64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  let base;
  const abrir = () => base ||= new Promise((ok, no) => { const r = indexedDB.open('mochi-avisos', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const kv = async (k, v) => { const t = (await abrir()).transaction('kv', v === undefined ? 'readonly' : 'readwrite'), s = t.objectStore('kv'), r = v === undefined ? s.get(k) : s.put(v, k); return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const pedir = async (ruta, o) => { const r = await fetch(NTFY + ruta, { ...o, signal: AbortSignal.timeout(12000), credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw Error('ntfy ' + r.status); return r.json(); };
  const p2 = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

  const pref = { vispera: true, manana: true, antes: true, justo: true };
  let on = false, falla = '', cuantos = 0, datos = null, alCambiar = () => {}, espera, cadena = Promise.resolve();

  /* qué avisar: [{at, t, b}] ordenado por hora */
  function planear(items, antes, ahora = Date.now()) {
    const r = [], dias = new Map(), corto = s => String(s).slice(0, 120), en = n => n < 60 ? n + ' minutos' : n === 60 ? 'una hora' : n / 60 + ' horas';
    for (const i of items) {
      if (i.done || !i.date) continue;
      dias.set(i.date, [...(dias.get(i.date) || []), i]);
      if (!i.time) continue;
      const h = +new Date(i.date + 'T' + i.time), donde = i.place ? ' ' + corto(i.place) + '.' : '';
      if (pref.antes) r.push({ at: h - antes * 6e4, t: corto(i.n), b: `En ${en(antes)}, a las ${i.time}.${donde}` });
      if (pref.justo) r.push({ at: h, t: corto(i.n), b: 'Es ahora.' + donde });
    }
    for (const [d, l] of dias) {
      l.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
      const x = new Date(d + 'T08:00'), v = new Date(x); v.setDate(v.getDate() - 1); v.setHours(20);
      const uno = l.length === 1, res = (cu) => ({ t: uno ? `${cu}: ${corto(l[0].n)}` : `${cu} tenés ${l.length} cosas`, b: uno ? (l[0].time ? `A las ${l[0].time}.` : 'Sin hora fija.') : corto(l.slice(0, 4).map(i => (i.time ? i.time + ' ' : '') + i.n).join(' · ') + (l.length > 4 ? ' y más' : '')).slice(0, 240) });
      if (pref.vispera) r.push({ at: +v, ...res('Mañana') });
      if (pref.manana) r.push({ at: +x, ...res('Hoy') });
    }
    const vivos = r.filter(x => x.at > ahora + 20000).sort((a, b) => a.at - b.at), tope = ahora + HORAS * 36e5, l = vivos.filter(x => x.at < tope).slice(0, MAX);
    return { l, sigue: vivos.length > l.length };
  }

  const clave = async () => { let k = await kv('clave'); if (!k) { k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await kv('clave', k); } return k; };
  async function cifrar(o) { const iv = crypto.getRandomValues(new Uint8Array(12)), s = new TextEncoder().encode(JSON.stringify(o)), x = new Uint8Array(Math.ceil((s.length + 1) / 512) * 512).fill(32); x.set(s); return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await clave(), x)); }
  const canal = () => 'm' + b64(crypto.getRandomValues(new Uint8Array(24)));
  const mandar = async (t, at, o) => pedir(`/${t}?at=${Math.round(at / 1000)}&firebase=no`, { method: 'POST', body: await cifrar(o), keepalive: true });
  async function suscribir() {
    const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription(), k = await kv('vapid');
    if (!s || !k || Date.now() - (await kv('vista') || 0) > 864e5) {
      const c = await pedir('/v1/config'); if (!c.enable_web_push || !c.web_push_public_key) throw Error('sin push');
      if (s && k !== c.web_push_public_key) { await s.unsubscribe(); s = null; }
      k = c.web_push_public_key; await kv('vapid', k); await kv('vista', Date.now());
    }
    return s || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: de64(k) });
  }
  async function escuchar(s, canales) { const j = s.toJSON(); await pedir('/v1/webpush', { method: 'POST', body: JSON.stringify({ endpoint: s.endpoint, auth: j.keys.auth, p256dh: j.keys.p256dh, topics: canales }), keepalive: true }); }

  async function sincronizar() {
    if (!on || !datos) return;
    const antesFalla = falla;
    try {
      if (Notification.permission !== 'granted') throw Error('permiso');
      const { items, antes } = datos(), { l, sigue } = planear(items, antes), ahora = Date.now(), s = await suscribir(), viejo = await kv('prog') || {}, prog = {};
      const pasado = (await kv('oido')) || {};
      for (const x of l) { const id = JSON.stringify(x); if (viejo[id]) prog[id] = viejo[id]; }
      // los que están por salir en este instante no se tocan
      for (const id in viejo) if (viejo[id] && viejo[id].at <= ahora + 20000 && viejo[id].at > ahora - 6e4) prog[id] = viejo[id];
      // si hay cosas más allá de los 3 días y no abre la app, le pide que la abra
      if (sigue) { const r = viejo.renovar; prog.renovar = r && r.at - ahora > 48 * 36e5 ? r : null; }
      for (const x of l) { const id = JSON.stringify(x); if (!prog[id]) { const t = canal(); await mandar(t, x.at, { t: x.t, b: x.b }); prog[id] = { t, at: x.at }; await kv('prog', { ...viejo, ...prog, renovar: prog.renovar || viejo.renovar }); } }
      if (sigue && !prog.renovar) { const t = canal(), at = ahora + 70 * 36e5; await mandar(t, at, { t: 'Abrime un segundito', b: 'Así te sigo avisando lo que viene.' }); prog.renovar = { t, at }; }
      const prueba = await kv('prueba'), canales = [...Object.values(prog).filter(Boolean).map(x => x.t), ...(prueba?.at > ahora - 6e4 ? [prueba.t] : [])].sort(), firma = s.endpoint + canales.join();
      if (pasado.firma !== firma || ahora - pasado.cuando > 432e5) { await escuchar(s, canales); await kv('oido', { firma, cuando: ahora }); }
      await kv('prog', prog); cuantos = l.length; falla = '';
    } catch (e) { falla = e.message === 'permiso' ? 'permiso' : 'red'; clearTimeout(espera); espera = setTimeout(sinc, 60000); }
    if (falla !== antesFalla) alCambiar();
  }
  const sinc = () => (clearTimeout(espera), espera = 0, cadena = cadena.then(sincronizar, sincronizar));

  self.Avisos = {
    sirve, pref, planear,
    get on() { return on; }, get falla() { return falla; }, get cuantos() { return cuantos; },
    get permiso() { return sirve ? Notification.permission : 'no'; },
    async empezar(f, g) { datos = f; alCambiar = g; if (!sirve) return; try { on = !!await kv('on'); Object.assign(pref, await kv('pref')); } catch {} if (on) sinc(); },
    cambio() { if (!on) return; clearTimeout(espera); espera = setTimeout(sinc, 1500); },
    /* tiene que llamarse directo desde un toque: si no, el iPhone no muestra la pregunta */
    async prender() {
      if (await Notification.requestPermission() !== 'granted') return 'permiso';
      try { await suscribir(); on = true; await kv('on', true); await sinc(); } catch { on = false; await kv('on', false).catch(() => {}); return 'red'; }
      if (falla) { const f = falla; on = false; falla = ''; clearTimeout(espera); await kv('on', false); return f; }
      return '';
    },
    async apagar() {
      on = false; falla = ''; cuantos = 0; clearTimeout(espera); await kv('on', false); await cadena.catch(() => {});
      try { const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (s) { const auth = s.toJSON().keys.auth, endpoint = s.endpoint; await s.unsubscribe(); await pedir('/v1/webpush', { method: 'DELETE', body: JSON.stringify({ endpoint, auth }) }); } } catch {}
      await kv('prog', {}); await kv('oido', {});
    },
    async elegir(k) { pref[k] = !pref[k]; await kv('pref', { ...pref }); this.cambio(); },
    async probar() { const t = canal(), at = Date.now() + 25000; await mandar(t, at, { t: 'Hola, soy Mochi', b: 'Los avisos funcionan.' }); await kv('prueba', { t, at }); await sinc(); if (falla) throw Error(falla); }
  };
  if (sirve) { document.addEventListener('visibilitychange', () => { if (document.hidden ? espera : on) sinc(); }); addEventListener('online', () => on && sinc()); }
})();
