/**
 * asus-llm — puerta del nodo LUMEN del Asus para la demo pública.
 *
 * POR QUÉ EXISTE: la demo no puede llevar la clave del nodo en la página (se copia),
 * y el nodo no puede estar expuesto sin puerta. Este Worker:
 *   · guarda la clave como SECRETO (nunca viaja al navegador),
 *   · cuenta los turnos de frontera por IP+sesión y día (KV), y
 *   · si se agota la cuota contesta 429 para que la demo caiga a la cadena free.
 *
 * NO deja usar modelos pro: solo lumen-ds* (subscriber). El rol de la clave del nodo
 * ya lo limita, pero se comprueba también aquí.
 */

const ORIGENES = [
  'https://lumen-wasm.cadences.app',
  'https://lumen-wasm.pages.dev',
  'http://127.0.0.1:8148',
  'http://localhost:8148',
];
const MODELOS = /^lumen-ds(-memory|-memory-plus)?$/;

const cors = (o) => ({
  'Access-Control-Allow-Origin': o || '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Cortesia',
  'Access-Control-Max-Age': '86400',
});
const json = (obj, status = 200, o) =>
  new Response(JSON.stringify(obj), { status, headers: { ...cors(o), 'Content-Type': 'application/json' } });

const dia = () => new Date().toISOString().slice(0, 10);

export default {
  async fetch(req, env) {
    const o = req.headers.get('Origin') || '';
    const permitido = ORIGENES.includes(o);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(o) });
    if (!permitido) return json({ error: { message: 'origen no permitido: ' + o } }, 403, o);

    const url = new URL(req.url);
    if (url.pathname === '/health') {
      return json({ ok: true, servicio: 'asus-llm', limite: Number(env.LIMITE || 5), nodo: !!env.ASUS_URL }, 200, o);
    }
    if (!url.pathname.endsWith('/v1/chat/completions')) {
      return json({ error: { message: 'ruta desconocida' } }, 404, o);
    }

    // ── cuota: por clave de cortesía si la hay; si no, por IP y día ─────────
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
      return json({
        error: {
          type: 'cuota',
          message: `cuota de frontera agotada (${limite} al día para ${quien}); la demo sigue en la cadena gratuita`,
          limite, usados, quien,
        },
      }, 429, o);
    }

    // ── cuerpo: solo modelos luminosos de DS ────────────────────────────────
    let body;
    try { body = await req.json(); } catch { return json({ error: { message: 'JSON inválido' } }, 400, o); }
    const modelo = String(body.model || 'lumen-ds-memory-plus');
    if (!MODELOS.test(modelo)) return json({ error: { message: 'modelo no permitido: ' + modelo } }, 403, o);
    if (!Array.isArray(body.messages) || !body.messages.length) {
      return json({ error: { message: 'faltan messages' } }, 400, o);
    }

    // ── al nodo ─────────────────────────────────────────────────────────────
    let r;
    try {
      r = await fetch(new URL('/v1/chat/completions', env.ASUS_URL), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.ASUS_KEY },
        body: JSON.stringify({
          model: modelo,
          messages: body.messages,
          max_tokens: Math.min(2000, Number(body.max_tokens || 1200)),
          temperature: body.temperature ?? 0.2,
          memory: true,
        }),
      });
    } catch (e) {
      return json({ error: { type: 'nodo', message: 'no se pudo llegar al nodo: ' + String(e).slice(0, 90) } }, 502, o);
    }
    if (!r.ok) {
      const t = await r.text();
      return json({ error: { type: 'nodo', status: r.status, message: t.slice(0, 200) } }, 502, o);
    }
    const datos = await r.json();
    // solo se cobra cuota si el nodo contestó
    await env.CUOTA.put(idCuota, String(usados + 1), { expirationTtl: 60 * 60 * 36 });
    return new Response(JSON.stringify({ ...datos, restantes: Math.max(0, limite - usados - 1), limite, quien }), {
      status: 200, headers: { ...cors(o), 'Content-Type': 'application/json' },
    });
  },
};
