/**
 * asus-llm — puerta de los nodos LUMEN para la demo pública.
 *
 * QUÉ HACE
 *   · guarda las claves de los nodos como SECRETOS (nunca viajan al navegador),
 *   · REPARTE la carga entre los nodos configurados por turnos (round-robin),
 *     con caída al otro si el elegido falla: no se manda dos veces la misma
 *     pregunta (una carrera doblaría el coste sin necesidad),
 *   · cuenta los turnos de frontera por IP y día (KV CUOTA) o por clave de
 *     cortesía (KV CLAVES), y contesta 429 para que la demo caiga a free.
 *
 * NODOS: ASUS_URL/ASUS_KEY y, cuando haya clave, NEFERU_URL/NEFERU_KEY.
 * La respuesta incluye `nodo` para poder ver quién contestó.
 */

const ORIGENES = [
  'https://lumen-wasm.cadences.app',
  'https://lumen-wasm.pages.dev',
  'http://127.0.0.1:8148',
  'http://localhost:8148',
  'http://127.0.0.1:8150',
  'http://localhost:8150',
  'https://lumen-inmo.pages.dev',
  'https://lumen-inmo.cadences.app',
  'https://lumen-inmo-nodo.pages.dev',
  'https://lumen-inmo-nodo.cadences.app',
];
const MODELOS = /^lumen-ds(-memory|-memory-plus)?$/;

const cors = (o) => ({
  'Access-Control-Allow-Origin': o || '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Cortesia, X-Nodo, X-Lumen-Session, X-LLM-Client, X-Lumen-Memory, X-Lumen-Rag-Scope',
  'Access-Control-Max-Age': '86400',
});
const json = (obj, status = 200, o) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors(o), 'Content-Type': 'application/json' } });

const dia = () => new Date().toISOString().slice(0, 10);

/**
 * Registro de nodos. DOS FUENTES, en este orden:
 *
 *  1. KV `NODOS` (clave `registro`) con [{nombre, url, clave, experto}]. Así se añade
 *     un nodo — `asus-nutrinen`, `asus-gh_moonbase2090-lumen`, el que sea — SIN tocar
 *     código ni redesplegar: una entrada en KV y su hostname en el túnel.
 *  2. Los secretos del despliegue (ASUS_URL/ASUS_KEY, NEFERU_URL/NEFERU_KEY), como
 *     respaldo si el KV está vacío: el Worker nunca se queda sin nodo por un fallo de KV.
 *
 * `experto` es la etiqueta de dominio ('tpv23', 'nutrinen', 'repo:owner/name'): la
 * demo la enseña y, más adelante, servirá para enrutar por tema.
 */
async function nodos(env) {
  const lista = [];
  try {
    const reg = await env.CUOTA.get('registro:nodos', 'json');
    if (Array.isArray(reg)) {
      for (const n of reg) {
        if (n && n.nombre && n.url && n.clave) {
          lista.push({ nombre: n.nombre, url: n.url, clave: n.clave, experto: n.experto || '' });
        }
      }
    }
  } catch { /* KV caído: se sigue con los secretos */ }
  if (lista.length) return lista;
  if (env.ASUS_URL && env.ASUS_KEY) lista.push({ nombre: 'asus', url: env.ASUS_URL, clave: env.ASUS_KEY, experto: 'lumen' });
  if (env.NEFERU_URL && env.NEFERU_KEY) lista.push({ nombre: 'neferu', url: env.NEFERU_URL, clave: env.NEFERU_KEY, experto: 'libros' });
  return lista;
}

async function preguntar(nodo, cuerpo, extra) {
  // `extra`: cabeceras de identidad de la conversacion que se reenvian al nodo
  // (X-Lumen-Session / X-LLM-Client). Sin esto, TODA llamada cae en la sesion
  // `default` del cliente y las pruebas del banco ensuciaban la memoria de la demo.
  const r = await fetch(new URL('/v1/chat/completions', nodo.url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + nodo.clave, ...(extra || {}) },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(nodo.nombre + ' ' + r.status + ': ' + t.slice(0, 140));
  }
  return await r.json();
}

export default {
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '';
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(o) });
    if (!ORIGENES.includes(o)) return json({ error: { message: 'origen no permitido: ' + o } }, 403, o);

    const url = new URL(req.url);
    const disponibles = await nodos(env);

    if (url.pathname === '/health' || url.pathname === '/nodos') {
      return json({
        ok: true, servicio: 'asus-llm', limite: Number(env.LIMITE || 5),
        nodos: disponibles.map((n) => ({ nombre: n.nombre, experto: n.experto || null })),
        apagados: ['asus', 'neferu'].filter((n) => !disponibles.some((d) => d.nombre === n)),
      }, 200, o);
    }
    /* ── HUECOS: lo que preguntan y el corpus no cubre ──────────────────────
       La demo avisa aquí cuando contesta 'fuera-del-corpus' o 'charla-sin-docs'.
       Es la materia prima para mejorar lo que se indexa: en vez de adivinar qué
       documentar, se lee lo que la gente pregunta de verdad. Por nodo y contando
       repeticiones (una pregunta repetida pesa más).                              */
    if (url.pathname === '/log' && req.method === 'POST') {
      let b;
      try { b = await req.json(); } catch { return json({ ok: false }, 400, o); }
      const q = String(b.pregunta || '').trim().slice(0, 300);
      if (!q) return json({ ok: false }, 400, o);
      const nodo = String(b.nodo || 'lumen').slice(0, 60);
      // id estable por pregunta normalizada (sin acentos ni signos)
      const norm = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
      let h = 0;
      for (let i = 0; i < norm.length; i++) h = (h * 31 + norm.charCodeAt(i)) >>> 0;
      const id = `hueco:${nodo}:${h.toString(16)}`;
      const prev = (await env.CLAVES.get(id, 'json')) || { pregunta: q, n: 0 };
      const nuevo = { pregunta: prev.pregunta || q, n: Number(prev.n || 0) + 1, via: String(b.via || '').slice(0, 40), ultima: new Date().toISOString() };
      await env.CLAVES.put(id, JSON.stringify(nuevo), { expirationTtl: 60 * 60 * 24 * 180 });
      return json({ ok: true, n: nuevo.n }, 200, o);
    }
    if (url.pathname === '/huecos') {
      if (!env.ADMIN_TOKEN || (req.headers.get('X-Admin') || '') !== env.ADMIN_TOKEN) {
        return json({ error: { message: 'no autorizado' } }, 401, o);
      }
      const pref = 'hueco:' + (url.searchParams.get('nodo') || '');
      const lista = await env.CLAVES.list({ prefix: pref, limit: 200 });
      const items = [];
      for (const k of lista.keys) {
        const v = await env.CLAVES.get(k.name, 'json');
        if (v) items.push(v);
      }
      items.sort((a, b) => b.n - a.n);
      return json({ ok: true, total: items.length, huecos: items.slice(0, 100) }, 200, o);
    }

    if (!url.pathname.endsWith('/v1/chat/completions')) return json({ error: { message: 'ruta desconocida' } }, 404, o);
    if (!disponibles.length) return json({ error: { type: 'nodo', message: 'ningún nodo configurado' } }, 502, o);

    // ── cuota ────────────────────────────────────────────────────────────────
    const cortesia = (req.headers.get('X-Cortesia') || '').trim();
    const ip = req.headers.get('CF-Connecting-IP') || 'sin-ip';
    let limite = Number(env.LIMITE || 5);
    let idCuota = `ip:${ip}:${dia()}`;
    let quien = 'anónimo';
    if (cortesia) {
      const c = await env.CLAVES.get('k:' + cortesia, 'json');
      if (!c || c.revocada) return json({ error: { message: 'clave de cortesía no válida' } }, 401, o);
      limite = Number(c.limite || limite);
      idCuota = `k:${cortesia}:${dia()}`;
      quien = c.nombre || 'cortesía';
    }
    const usados = Number((await env.CUOTA.get(idCuota)) || 0);
    if (usados >= limite) {
      return json({ error: { type: 'cuota', message: `cuota de frontera agotada (${limite} al día para ${quien}); la demo sigue en la cadena gratuita`, limite, usados, quien } }, 429, o);
    }

    // ── cuerpo ───────────────────────────────────────────────────────────────
    let body;
    try { body = await req.json(); } catch { return json({ error: { message: 'JSON inválido' } }, 400, o); }
    const modelo = String(body.model || 'lumen-ds-memory-plus');
    if (!MODELOS.test(modelo)) return json({ error: { message: 'modelo no permitido: ' + modelo } }, 403, o);
    if (!Array.isArray(body.messages) || !body.messages.length) return json({ error: { message: 'faltan messages' } }, 400, o);

    const quieroFlujo = body.stream === true;
    const cuerpo = {
      model: modelo,
      messages: body.messages,
      max_tokens: Math.min(2000, Number(body.max_tokens || 1200)),
      temperature: body.temperature ?? 0.2,
      memory: true,
      ...(quieroFlujo ? { stream: true } : {}),
      // reasoning_effort del cliente (p.ej. "none" para el turno de voz): se reenvia al nodo,
      // que solo lo pasa a DeepSeek. Si no viene, no se manda nada.
      ...(body.reasoning_effort ? { reasoning_effort: String(body.reasoning_effort).slice(0, 24) } : {}),
    };

    // ── reparto por turnos, con caída al otro nodo ───────────────────────────
    // X-Nodo fuerza uno concreto (para probar); si no, round-robin en KV.
    const forzado = (req.headers.get('X-Nodo') || '').trim();
    let orden;
    if (forzado) {
      orden = [...disponibles].sort((a, b) => {
        const aOk = a.nombre === forzado || a.experto === forzado;
        const bOk = b.nombre === forzado || b.experto === forzado;
        return aOk === bOk ? 0 : aOk ? -1 : 1;
      });
    } else {
      const n = Number((await env.CUOTA.get('rr')) || 0) + 1;
      await env.CUOTA.put('rr', String(n), { expirationTtl: 60 * 60 * 24 * 7 });
      orden = disponibles.slice(n % disponibles.length).concat(disponibles.slice(0, n % disponibles.length));
    }

    const fallos = [];
    for (const nodo of orden) {
      try {
        const extra = {};
        const ses = (req.headers.get('X-Lumen-Session') || '').trim();
        const cli = (req.headers.get('X-LLM-Client') || '').trim();
        if (ses) extra['X-Lumen-Session'] = ses.slice(0, 64);
        if (cli) extra['X-LLM-Client'] = cli.slice(0, 40);
        const mem = (req.headers.get('X-Lumen-Memory') || '').trim();
        if (mem) extra['X-Lumen-Memory'] = mem.slice(0, 8);
        const rsc = (req.headers.get('X-Lumen-Rag-Scope') || '').trim();
        if (rsc) extra['X-Lumen-Rag-Scope'] = rsc.slice(0, 200);
        if (quieroFlujo) {
          // STREAMING (14-dic-2026): se pide al nodo con stream:true y se DEVUELVE su
          // cuerpo SSE tal cual (los deltas van llegando). Nada de r.json(): eso
          // esperaría la respuesta entera y es justo lo que live quiere evitar.
          const r = await fetch(new URL('/v1/chat/completions', nodo.url), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + nodo.clave, ...extra },
            body: JSON.stringify(cuerpo),
          });
          if (!r.ok) { const t = await r.text(); throw new Error(nodo.nombre + ' ' + r.status + ': ' + t.slice(0, 140)); }
          await env.CUOTA.put(idCuota, String(usados + 1), { expirationTtl: 60 * 60 * 36 });
          return new Response(r.body, { status: 200, headers: { ...cors(o), 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' } });
        }
        const datos = await preguntar(nodo, cuerpo, extra);
        await env.CUOTA.put(idCuota, String(usados + 1), { expirationTtl: 60 * 60 * 36 });
        return new Response(JSON.stringify({
          ...datos, nodo: nodo.nombre, experto: nodo.experto || '', restantes: Math.max(0, limite - usados - 1), limite, quien,
          ...(fallos.length ? { fallos } : {}),
        }), { status: 200, headers: { ...cors(o), 'Content-Type': 'application/json' } });
      } catch (e) {
        fallos.push(String(e.message || e).slice(0, 140));
      }
    }

    return json({ error: { type: 'nodo', message: 'ningún nodo contestó', fallos } }, 502, o);
  },
};
