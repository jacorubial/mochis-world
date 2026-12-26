/* Guardado en el propio dispositivo (IndexedDB). Imita la misma interfaz que usa la app: db.doc, db.collection y onSnapshot. */
(() => {
  let base = null, docs = new Map();
  const subs = new Set();
  const canal = 'BroadcastChannel' in self ? new BroadcastChannel('mochi') : null;
  const abrir = () => new Promise((ok, no) => {
    const r = indexedDB.open('mochis-world', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('docs');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  const leer = () => new Promise((ok, no) => {
    const m = new Map(), c = base.transaction('docs').objectStore('docs').openCursor();
    c.onsuccess = () => { const x = c.result; if (x) { m.set(x.key, x.value); x.continue(); } else ok(m); };
    c.onerror = () => no(c.error);
  });
  // cambios: [[ruta, datos | null], ...] en una sola transacción: o se guarda todo o nada
  const escribir = cambios => new Promise((ok, no) => {
    const t = base.transaction('docs', 'readwrite'), s = t.objectStore('docs');
    for (const [k, v] of cambios) v === null ? s.delete(k) : s.put(v, k);
    t.oncomplete = () => {
      for (const [k, v] of cambios) v === null ? docs.delete(k) : docs.set(k, v);
      subs.forEach(f => f()); canal?.postMessage(1); ok();
    };
    t.onerror = t.onabort = () => no({ code: t.error?.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable' });
  });
  const copia = o => JSON.parse(JSON.stringify(o)), meta = { fromCache: false };
  const oir = (dar, f) => { const g = () => f(dar()); subs.add(g); setTimeout(g); return () => subs.delete(g); };
  const doc = p => ({
    id: p.split('/').pop(), path: p,
    set: d => escribir([[p, copia(d)]]),
    update: async d => { if (!docs.has(p)) throw { code: 'invalid_argument' }; return escribir([[p, { ...docs.get(p), ...copia(d) }]]); },
    delete: () => escribir([[p, null]]),
    onSnapshot: f => oir(() => ({ id: p.split('/').pop(), exists: docs.has(p), data: () => docs.get(p), metadata: meta }), f)
  });
  const db = {
    doc,
    collection: c => ({
      path: c, doc: id => doc(c + '/' + id),
      onSnapshot: f => oir(() => ({ docs: [...docs].filter(([k]) => k.startsWith(c + '/')).map(([k, v]) => ({ id: k.slice(c.length + 1), data: () => v })), metadata: meta }), f)
    })
  };
  const lista = abrir().then(async b => { base = b; docs = await leer(); navigator.storage?.persist?.().catch(() => {}); return db; });
  if (canal) canal.onmessage = async () => { docs = await leer(); subs.forEach(f => f()); };

  const RUTA = /^data\/users\/yo\/(config|listas\/(items|mov)\/[\w-]{1,80})$/;
  self.Mochi = {
    db: () => lista,
    exportar: () => JSON.stringify({ app: 'mochis-world', v: 1, fecha: new Date().toISOString(), docs: Object.fromEntries(docs) }),
    revisar(txt) {
      let o; try { o = JSON.parse(txt); } catch { return null; }
      if (o?.app !== 'mochis-world' || !o.docs || typeof o.docs !== 'object') return null;
      return Object.entries(o.docs).filter(([k, v]) => RUTA.test(k) && v && typeof v === 'object' && !Array.isArray(v));
    },
    importar: escribir,

    /* Separa un texto suelto en cosas, con reglas simples y sin internet. */
    separar(txt, hoy) {
      const p2 = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      const llano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
      const VERBO = /^(?:(?:tengo|hay|tenemos) que |hay que |que |no olvidar(?:me)? (?:de )?|acordarme de )?(?:[a-z]{2,}(?:ar|er|ir)(?:l[eoa]s?|me|se|nos)*|llama|compra|manda)\b/;
      const EVENTO = /\b(reunion|turno|cumple(?:anos)?|acto|cena|almuerzo|medic[oa]|dentista|charla|visita|audiencia|clase|entrevista|partido|viaje|misa)\b/;
      const INICIO = new RegExp('^(?:(?:el |la |este |esta |pasado )*(?:' + DIAS.join('|') + '|hoy|manana)\\b|a las \\d|(?:tengo |hay )?(?:el |la |una? )?' + EVENTO.source + ')');
      const NOVERBO = /^(ayer|mujer|taller|alquiler|lugar|mar|par|bar|azucar|celular|familiar|hogar|collar|placer|poder|militar|escolar|dolar)\b/;
      const empieza = s => { const t = llano(s); return (VERBO.test(t) && !NOVERBO.test(t)) || INICIO.test(t); };
      const partes = [];
      for (const r of txt.split(/\n+/)) {
        const linea = r.replace(/^[\s\-•*]+/, '').trim(); if (!linea) continue;
        let nueva = true;
        const tr = linea.split(/(\s*(?:[;,](?!\d)|\.(?=\s|$))\s*|\s+(?:y|e|después|despues|también|tambien)\s+)/i);
        for (let i = 0; i < tr.length; i += 2) {
          const t = tr[i].replace(/^(?:y|después|despues|también|tambien)\s+/i, '').trim(), sep = tr[i - 1] || ''; if (!t) continue;
          const ult = partes[partes.length - 1];
          if (nueva || /[;.]/.test(sep) || empieza(t)) { partes.push({ t, compra: /^(?:(?:tengo|hay) que )?compr/.test(llano(t)) }); nueva = false; }
          else if (ult.compra) partes.push({ t, compra: true });
          else ult.t += sep.replace(/\s+/g, ' ') + t;
        }
      }
      const base = new Date(hoy + 'T12:00');
      return partes.map(({ t, compra }) => {
        let s = t; const o = { type: 'tarea', title: '', date: '', time: '', person: '' };
        const saca = (re, fn) => { const m = llano(s).match(re); if (!m || llano(s).length !== s.length) return false; if (fn(m) === false) return false; s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)); return true; };
        const mas = n => { const d = new Date(base); d.setDate(d.getDate() + n); return iso(d); };
        s = s.normalize('NFC');
        const hora = (h, m, franja) => { h = +h; m = m === 'media' ? 30 : m === 'cuarto' ? 15 : +(m || 0); if (h > 23 || m > 59) return false; if (/tarde|noche/.test(franja || '') && h < 12) h += 12; else if (!franja && h > 0 && h < 7) h += 12; o.time = p2(h) + ':' + p2(m); };
        saca(/\b(?:a|tipo|desde) las? (\d{1,2})(?:(?::|\.| y )(\d\d|media|cuarto))?(?: ?(?:hs|horas|h)\b)?(?: (?:de|a|por) la (manana|tarde|noche))?/, m => hora(m[1], m[2], m[3])) || saca(/\b(\d{1,2}):(\d\d)(?: ?hs)?\b/, m => hora(m[1], m[2], 'x')) || saca(/\b(\d{1,2}) ?hs\b/, m => hora(m[1], 0, 'x'));
        const fecha = (d, mes) => { const a = base.getFullYear(); let f = new Date(a, mes, d, 12); if (f.getDate() !== d || f.getMonth() !== mes) return false; if (iso(f) < hoy) f = new Date(a + 1, mes, d, 12); o.date = iso(f); };
        saca(/\bpasado manana\b/, () => { o.date = mas(2); }) || saca(/\bhoy\b/, () => { o.date = hoy; }) || saca(/(?<!(?:a|de|por|en|esta) la )(?<!\bla )\bmanana\b/, () => { o.date = mas(1); })
          || saca(new RegExp('\\b(?:el )?(?:' + DIAS.join('|') + ')? ?(?:el )?(\\d{1,2}) de (' + MES.join('|') + ')\\b'), m => fecha(+m[1], MES.indexOf(m[2]))) || saca(/\b(?:el )?(\d{1,2})\/(\d{1,2})\b/, m => fecha(+m[1], m[2] - 1))
          || saca(new RegExp('\\b(?:(?:para )?(?:el |este )(?:proximo )?)?(' + DIAS.join('|') + ')(?: que viene)?\\b'), m => { o.date = mas(((DIAS.indexOf(m[1]) - base.getDay() + 6) % 7) + 1); });
        s = s.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').replace(/^[\s,.:]+|[\s,.:]+$/g, '').replace(/^(?:(?:tengo|hay|tenemos) que|que|acordarme de)\s+/i, '');
        const contacto = s.match(/^(llam[aá](?:r|me|le)?(?:le|lo|la)?|hablar|habl[aá]|escribir(?:le)?|avisar(?:le)?|responder(?:le)?|contestar(?:le)?|mandar(?:le)?(?: un)? (?:mensaje|whatsapp|wasap)|mensaje|whatsapp)\s+(?:a|al|con|para)\s+(.+)$/i);
        if (compra) { o.type = 'compra'; s = s.replace(/^comprar(?:le|me)?\s+/i, ''); }
        else if (contacto) {
          o.type = /^(llam|habl)/i.test(contacto[1]) ? 'llamada' : 'mensaje';
          const m = contacto[2].match(/^(.+?)(?:\s+(?:por|para|sobre|que|porque|si)\s+(.+))?$/i); o.person = m[1].replace(/^(la|el)\s+/i, ''); s = m[2] || '';
        } else if (EVENTO.test(llano(s)) && !/^(preparar|armar|organizar|pedir|sacar|confirmar|cancelar)/.test(llano(s))) { o.type = 'evento'; s = s.replace(/^(?:tengo|hay)\s+/i, ''); }
        o.title = s ? s[0].toUpperCase() + s.slice(1) : ''; if (o.person) o.person = o.person[0].toUpperCase() + o.person.slice(1);
        const k = llano(t);
        if (/\b(informe|expediente|oficina|intendent[ea]|contador[a]?|secretari[ao]|municip\w*|reunion|presupuesto|recaudacion|equipo|jef[ea]|firmar|licitacion|audiencia)\b/.test(k)) o.area = 'trabajo';
        else if (compra || /\b(hij[oa]s?|mama|papa|medic[oa]|dentista|turno|casa|cumple\w*|super|amig[oa]s?|farmacia|perr[oa]|gat[oa]|cena|gimnasio|abuel[oa])\b/.test(k)) o.area = 'vida';
        return o;
      }).filter(o => o.title || o.person);
    }
  };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active.postMessage('sonidos')).catch(() => {}));
})();
