/* Memoria de conversación, notas de la rutina y acta del informe.
 * Sin DOM: reciben un almacén (ver almacen.js) y devuelven datos. */
import { NL } from './util.js';

/* ── memoria de la conversación (sobrevive a la recarga) ───────────────────────
 * Son TURNOS {u,a}. Nunca se corta un turno: se tiran los viejos enteros.       */
export function crearMemoria({ almacen, clave = 'lw_voz_mem', max = 8, alPrompt = 4, alCambiar } = {}) {
  const leer = () => {
    const m = almacen.leer(clave, {});
    if (Array.isArray(m.turnos)) return { turnos: m.turnos };
    // migración del formato viejo {hist} -> turnos
    const turnos = [];
    let u = null;
    for (const linea of String(m.hist || '').split(NL)) {
      if (linea.startsWith('U: ')) u = linea.slice(3);
      else if (linea.startsWith('A: ') && u !== null) { turnos.push({ u, a: linea.slice(3) }); u = null; }
    }
    return { turnos };
  };
  const guardar = (entrada, respuesta) => {
    const { turnos } = leer();
    if (entrada && respuesta) turnos.push({ u: String(entrada), a: String(respuesta) });
    const m = { turnos: turnos.slice(-max) };
    almacen.escribir(clave, m);
    if (alCambiar) alCambiar(m);
    return m;
  };
  /* Los últimos `alPrompt` turnos, que es lo que va al prompt de la rutina. */
  const turnosAlPrompt = (n = alPrompt) => leer().turnos.slice(-n);
  const borrar = () => { almacen.borrar(clave); if (alCambiar) alCambiar({ turnos: [] }); };
  return { clave, max, alPrompt, leer, guardar, turnosAlPrompt, borrar };
}

/* ── notas: espacio propio de la rutina (lo que ha aprendido) ────────────────── */
export function crearNotas({ almacen, clave = 'lw_notas', max = 6, alCambiar } = {}) {
  const leer = () => { const n = almacen.leer(clave, []); return Array.isArray(n) ? n : []; };
  const guardar = (nota) => {
    const t = String(nota || '').trim();
    if (!t) return leer();
    const notas = leer().filter((x) => x !== t);
    notas.push(t);
    const out = notas.slice(-max);
    almacen.escribir(clave, out);
    if (alCambiar) alCambiar(out);
    return out;
  };
  const borrar = () => { almacen.borrar(clave); if (alCambiar) alCambiar([]); };
  return { leer, guardar, borrar };
}

/* ── acta del informe (demo/voz/informe.html) ───────────────────────────────────
 * Guarda SOLO lo que ya existe al cerrar el turno: ni modelo ni motor.
 * La memoria de contexto son 8 turnos {u,a}; esto es el acta: 50 turnos con
 * metadatos. `docsDe(id)` resuelve un id de trozo al documento del corpus.      */
export function crearActa({ almacen, clave = 'lw_voz_log', max = 50, docsDe = () => null } = {}) {
  const leer = () => { const l = almacen.leer(clave, []); return Array.isArray(l) ? l : []; };

  /* Los trozos del contexto: id, título del documento y % respecto al mejor de ESE turno. */
  const docsDelCtx = (ctx) => {
    const lineas = String(ctx || '').split(NL).map((l) => l.trim()).filter(Boolean);
    const punt = lineas.map((l) => { const m = l.match(/\(s=([\d.]+)\)/); return m ? Number(m[1]) : 0; });
    const mejor = Math.max(...punt, 0.01);
    return lineas.map((l, k) => {
      const mm = l.match(/^—\s+\[([^\]]+)\]/);
      const id = mm ? mm[1] : '';
      const d = docsDe(id) || docsDe(String(id).split('#')[0] + '#0') || null;
      return { slug: String(id).split('#')[0], titulo: d ? d.t : '', pct: Math.round((punt[k] / mejor) * 100) };
    }).filter((x) => x.slug);
  };

  /* `r` es la salida del turno; `meta` lleva lo que no viene en r:
   * { modelo, voz, locuciones }.                                                 */
  const registrar = (entrada, r, meta = {}) => {
    const log = leer();
    const fila = {
      i: log.length + 1,
      t: new Date().toISOString(),
      u: String(entrada || ''),
      a: String(r.out || ''),
      via: String(r.via || ''),
      tono: String(r.tono || ''),
      modelo: meta.modelo || '',
      ms: Math.round(r.total || 0),
      msLLM: Math.round(r.tLLM || 0),
      llamadas: (r.prompts || []).length,
      error: r.error ? String(r.error).slice(0, 120) : '',
      html: !!r.html,
      voz: meta.voz || '',
      locuciones: Number(meta.locuciones) || 0,
      docs: docsDelCtx(r.ctx),
    };
    log.push(fila);
    almacen.escribir(clave, log.slice(-max));
    return fila;
  };

  const borrar = () => almacen.borrar(clave);
  return { clave, max, leer, docsDelCtx, registrar, borrar };
}
