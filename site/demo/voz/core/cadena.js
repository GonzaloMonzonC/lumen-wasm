/* Cadena de modelos: frontera (Worker asus-llm) → cadena free (OpenRouter vía
 * cadences.app) → continuación de respuestas cortadas.
 * No toca DOM: callbacks para avisos y un almacén para recordar host/proveedor/cuota. */
import { sinFirma } from '../texto.js';
import { NL } from './util.js';

export function crearCadena({
  worker = 'https://asus-llm.gonzalomonzonc.workers.dev',
  hosts = ['https://cadences.app', 'https://cadences.pages.dev'],
  modelos = ['nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
  frontera = 'lumen-ds-memory-plus',
  razonamiento = '',     // reasoning_effort para la frontera ('' = no se manda; 'none' = sin razonar)
  fetchImpl = (...a) => fetch(...a),
  almacen,
  timeout = 12000,
  alPaso = null,          // (clave, forzar) → para decir «LARGO» si la frontera tarda
  alCambiar = null,       // (estado) → cuando cambia cuota / proveedor usado
} = {}) {
  let hostBueno = almacen.leerTexto('lw_host', '');
  let proveedor = almacen.leerTexto('lw_proveedor', 'auto');        // 'auto' | 'free'
  let cuota = almacen.leer('lw_cuota', null) || { restantes: null, limite: 5, dia: '' };
  let nodo = almacen.leerTexto('lw_nodo', '');
  let proveedorUsado = '';
  let motivoProveedor = '';
  let continuaciones = 0;
  let llamadas = 0;

  const avisar = () => { if (alCambiar) { try { alCambiar({ proveedorUsado, motivoProveedor, cuota, continuaciones, llamadas }); } catch { /* no rompe el turno */ } } };

  /* Con la red caída, `fetch` no falla: se queda hasta que Chrome lo aborta (~30 s).
   * Aquí se corta a los pocos segundos.                                          */
  async function fetchTimeout(url, opciones = {}, ms = timeout) {
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), ms);
    try { return await fetchImpl(url, { ...opciones, signal: c.signal }); }
    finally { clearTimeout(t); }
  }
  const esRed = (e) => /Failed to fetch|NetworkError|abort/i.test(String(e && e.message ? e.message : e));

  /* Host con caída: cadences.pages.dev puede estar bloqueado mientras el dominio
   * propio responde. Se prueban en orden y se recuerda el que funcione.          */
  async function pideApi(ruta, opciones, ms) {
    const orden = hostBueno ? [hostBueno, ...hosts.filter((h) => h !== hostBueno)] : hosts;
    let ultimo = null;
    for (const host of orden) {
      try {
        const r = await fetchTimeout(host + ruta, opciones, ms);
        if (host !== hostBueno) { hostBueno = host; almacen.escribirTexto('lw_host', host); }
        return r;
      } catch (e) { ultimo = e; }
    }
    throw ultimo || new Error('sin red');
  }

  async function tokenSesion(forzar) {
    const g = almacen.leer('lw_ses', null);
    if (!forzar && g && g.exp > Date.now()) return g.token;
    const r = await pideApi('/api/session', {}, 8000);
    if (r.status === 403) throw new Error('la cadena free no admite este origen');
    if (!r.ok) throw new Error('sesión HTTP ' + r.status);
    const d = await r.json();
    if (!d.token) throw new Error('sesión sin token');
    almacen.escribir('lw_ses', { token: d.token, exp: Date.now() + 5 * 3600e3 });
    return d.token;
  }

  async function unModelo(modelo, prompt, maxTok) {
    let tok = await tokenSesion(false);
    const cuerpo = JSON.stringify({
      email: 'ecos-free@cadences.ai', provider: 'openrouter', model: modelo,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: maxTok, temperature: 0.2, freeOnly: true,
    });
    const pide = (t) => pideApi('/api/ai-providers/chat-stream-demos', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-ECOS-Session': t }, body: cuerpo,
    }, 15000);
    let r = await pide(tok);
    if (r.status === 401) { tok = await tokenSesion(true); r = await pide(tok); }
    if (r.status === 403) throw new Error('la cadena free no admite este origen');
    if (r.status === 428 || r.status === 429) throw new Error('cupo agotado para tu IP: prueba en un rato');
    if (!r.ok) throw new Error('modelo HTTP ' + r.status);
    llamadas++;
    const crudo = await r.text();
    let out = '';
    for (const linea of crudo.split(NL)) {
      if (!linea.startsWith('data: ')) continue;
      try { const d = JSON.parse(linea.slice(6)); if (d.text) out += d.text; } catch { /* event: */ }
    }
    return out.trim();
  }

  async function cadenaFree(prompt, maxTok = 160) {
    let ultimo = '';
    for (const modelo of modelos) {
      try { return await unModelo(modelo, prompt, maxTok); }
      catch (e) {
        ultimo = String(e && e.message ? e.message : e);
        if (esRed(e)) throw new Error('sin red: no se pudo llegar a la cadena free');
      }
    }
    throw new Error(ultimo || 'ningún modelo respondió');
  }

  /* Llamada corta de apoyo (sugerencias, títulos): frontera primero y, si no hay
   * cuota o falla, la cadena free. No toca el contador de llamadas de la respuesta. */
  async function modeloRapido(prompt, tope = 260) {
    if (proveedor === 'auto') {
      try {
        const r = await fetchTimeout(worker + '/v1/chat/completions', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: frontera, messages: [{ role: 'user', content: String(prompt) }], max_tokens: tope }),
        }, 25000);
        if (r.ok) {
          const d = await r.json();
          const t = (d.choices || [{}])[0].message?.content || '';
          if (t.trim()) {
            cuota = { restantes: d.restantes, limite: d.limite, dia: new Date().toISOString().slice(0, 10) };
            avisar();
            return t;
          }
        }
      } catch { /* cae a free */ }
    }
    return await cadenaFree(String(prompt), tope);
  }

  /* ── corte de respuesta: detectar y continuar ──────────────────────────────── */
  const terminada = (t) => /[.!?…»”")\]]\s*$/.test(String(t || '').trim());
  const PALABRA_FIN = /([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,})[\s,;:.!?]*$/;
  const PALABRA_INI = /^[\s,;:]*([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)/;
  const unirSinSolape = (a, b) => {
    let t = String(a || '');
    let n = String(b || '');
    for (let k = Math.min(120, t.length, n.length); k >= 12; k--) {   // trozo repetido
      if (t.slice(-k) === n.slice(0, k)) { n = n.slice(k); break; }
    }
    const fin = (t.match(PALABRA_FIN) || [])[1];                     // última palabra
    const ini = (n.match(PALABRA_INI) || [])[1];
    if (fin && ini && fin.toLowerCase() === ini.toLowerCase()) n = n.slice(n.indexOf(ini) + ini.length);
    if (!n.trim()) return t;
    return t + (t.endsWith(' ') || /^[\s,;:.!?]/.test(n) ? '' : ' ') + n;
  };

  /* Llamada CRUDA: frontera (si `proveedor === 'auto'`) y, si no, cadena free. */
  async function crudo(p, tp, paso = alPaso) {
    if (proveedor === 'auto') {
      try {
        const aviso = setTimeout(() => { if (paso) paso('LARGO', true); }, 7000);
        const r = await fetchTimeout(worker + '/v1/chat/completions', {
          method: 'POST',
          headers: nodo
            ? { 'Content-Type': 'application/json', 'X-Nodo': nodo }
            : { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: frontera, messages: [{ role: 'user', content: String(p) }], max_tokens: tp, ...(razonamiento ? { reasoning_effort: razonamiento } : {}) }),
        }, 60000).finally(() => clearTimeout(aviso));
        if (r.ok) {
          const d = await r.json();
          const txt = (d.choices || [{}])[0].message?.content || '';
          if (txt.trim()) {
            cuota = { restantes: d.restantes, limite: d.limite, dia: new Date().toISOString().slice(0, 10) };
            almacen.escribir('lw_cuota', cuota);
            proveedorUsado = 'frontera · ' + (d.nodo || 'nodo') + (d.experto ? ' (' + d.experto + ')' : '') + ' · ' + (d.model || 'ds');
            avisar();
            return txt;
          }
        } else if (r.status === 429) {
          cuota = { restantes: 0, limite: cuota.limite || 5, dia: new Date().toISOString().slice(0, 10) };
          almacen.escribir('lw_cuota', cuota);
          motivoProveedor = 'cuota de frontera agotada: sigo en free';
        } else {
          motivoProveedor = 'la frontera no contestó (' + r.status + '): sigo en free';
        }
      } catch (e) {
        motivoProveedor = esRed(e) ? 'sin red para la frontera: sigo en free' : 'frontera: ' + String(e.message || e).slice(0, 60);
      }
    }
    proveedorUsado = 'free';
    avisar();
    return await cadenaFree(String(p), tp);
  }

  /* Continúa hasta 2 veces una respuesta que no acaba en signo de cierre. */
  async function completar(texto, topeBase, pedir = crudo) {
    let t = String(texto || '').trim();
    for (let i = 0; i < 2 && t && !terminada(t); i++) {
      const cola = t.slice(-700);
      try {
        const mas = sinFirma(String(await pedir(
          'Continúa EXACTAMENTE donde se cortó este texto. No repitas nada de lo ya escrito, '
          + 'no saludes, no expliques y no empieces de cero: sigue la frase y termínala.' + NL + NL
          // 19-dic-2026: con 500 tokens la frontera contesta 502 (<800) y la
          // continuacion fallaba en silencio: se devolvia el texto cortado.
          + 'TEXTO HASTA EL CORTE:' + NL + cola, Math.max(800, Math.min(topeBase || 800, 1200)))).trim());
        if (!mas) break;
        t = unirSinSolape(t, mas);
        continuaciones++;
      } catch { break; }
    }
    return t;
  }

  /* Responde a un prompt como hace el callback del motor: quita la marca de fase
   * [PASO:X] (la usa el host para decir en voz alta en qué se está), llama a la
   * cadena y CONTINÚA si la respuesta se ha cortado.                           */
  async function responder(promptCrudo, { tope = 800, paso = alPaso } = {}) {
    let prompt = String(promptCrudo || '');
    const mm = prompt.match(/^\[PASO:([A-Z]+)\]/);
    if (mm) { if (paso) paso(mm[1]); prompt = prompt.slice(mm[0].length); }
    const t0 = performance.now();
    try {
      const txt = sinFirma(await crudo(prompt, tope, paso));
      if (!String(txt || '').trim()) return { texto: 'NADA', error: 'respuesta vacía', ms: performance.now() - t0, prompt };
      const final = await completar(String(txt), tope, (p, tp) => crudo(p, tp, paso));
      return { texto: final, error: '', ms: performance.now() - t0, prompt };
    } catch (e) {
      return { texto: 'NADA', error: String(e && e.message ? e.message : e), ms: performance.now() - t0, prompt };
    }
  }

  /* ── FLUJO (streaming SSE) ──────────────────────────────────────────────────
   * Pide al worker con stream:true y llama a `alTrozo(delta, acumulado)` con cada
   * trozo de texto que llega del nodo (el nodo reemite los deltas del upstream).
   * Solo por la frontera: la cadena free no tiene streaming; si `proveedor` es
   * 'free' se responde de la forma normal y se llama a alTrozo una vez al final.
   * Devuelve la MISMA forma que `responder`: { texto, error, ms, prompt }.     */
  /* ── FLUJO (streaming SSE) — CON TIEMPOS MÁXIMOS (15-dic-2026) ─────────────
   * Si el nodo se cuelga (ni cabeceras, ni datos, ni fin) la página no puede quedarse
   * en «preguntando…» para siempre. Tres límites con AbortController:
   *   primerByteMs (45 s) · atascoMs (30 s sin NINGÚN dato entre trozos) · totalMs (150 s).
   * Al cortar: si aún no había texto -> caída a la cadena free (igual que un fallo de
   * frontera); si ya había texto -> se devuelve lo recibido con `error` marcando el corte.
   * Pide al worker con stream:true y llama a `alTrozo(delta, acumulado)`. Solo por la
   * frontera: si `proveedor` no es 'auto' responde `responder` y avisa una vez al final.
   * Devuelve la MISMA forma que `responder`: { texto, error, ms, prompt }.       */
  async function responderFlujo(promptCrudo, {
    tope = 800, paso = alPaso, alTrozo = null, signal = null,
    primerByteMs = 45000, atascoMs = 30000, totalMs = 150000,
  } = {}) {
    let prompt = String(promptCrudo || '');
    const mm = prompt.match(/^\[PASO:([A-Z]+)\]/);
    if (mm) { if (paso) paso(mm[1]); prompt = prompt.slice(mm[0].length); }
    const t0 = performance.now();
    if (proveedor !== 'auto') {
      const r = await responder(prompt, { tope, paso });
      if (alTrozo && r.texto && r.texto !== 'NADA') alTrozo(r.texto, r.texto);
      return r;
    }
    let texto = '';
    let ctl = null;
    let bomba = null;
    let corte = '';
    const queda = () => totalMs - (performance.now() - t0);
    const armar = (ms, etiqueta) => {
      if (bomba) clearTimeout(bomba);
      const restante = queda();
      const m = Math.max(0, Math.min(ms, restante));
      const etq = restante <= ms ? 'tiempo total agotado' : etiqueta;
      bomba = setTimeout(() => { corte = etq + ' tras ' + Math.round(m) + ' ms'; try { if (ctl) ctl.abort(); } catch { /* nada */ } }, m);
    };
    const desarmar = () => { if (bomba) { clearTimeout(bomba); bomba = null; } };
    try {
      ctl = new AbortController();
      // cancelacion EXTERNA (barge-in del micro): mismo camino que un limite de tiempo
      if (signal) {
        if (signal.aborted) { corte = 'cancelado'; ctl.abort(); }
        else signal.addEventListener('abort', () => { corte = 'cancelado'; try { ctl.abort(); } catch { /* nada */ } }, { once: true });
      }
      // promesa que se rechaza al abortar: la espera del lector no se queda colgada
      // (en el navegador aborta también el fetch; con flujos de mentira en Node, no)
      let alAbortar = null;
      const esperaAborto = new Promise((_, rech) => {
        alAbortar = () => rech(Object.assign(new Error('abortado'), { name: 'AbortError' }));
        ctl.signal.addEventListener('abort', alAbortar);
      });
      esperaAborto.catch(() => {});
      armar(primerByteMs, 'sin cabeceras');
      const r = await fetchImpl(worker + '/v1/chat/completions', {
        method: 'POST',
        headers: nodo
          ? { 'Content-Type': 'application/json', 'X-Nodo': nodo }
          : { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: frontera, messages: [{ role: 'user', content: prompt }], max_tokens: tope, stream: true, ...(razonamiento ? { reasoning_effort: razonamiento } : {}) }),
        signal: ctl.signal,
      });
      if (!r.ok || !r.body) {
        desarmar();
        // sin flujo no hay nada que reemitir: se intenta la cadena free igual que hace
        // `responder()` (si también falla, ahí acaba). Solo se avisa UNA vez, al final.
        const alt = await responder(prompt, { tope, paso });
        if (alt && alt.texto && alt.texto !== 'NADA') {
          if (alTrozo) alTrozo(alt.texto, alt.texto);
          return alt;
        }
        return { texto: 'NADA', error: 'frontera HTTP ' + r.status + ' (flujo)', ms: performance.now() - t0, prompt };
      }
      const lector = r.body.getReader();
      const dec = new TextDecoder();
      let resto = '';
      armar(atascoMs, 'atasco');
      for (;;) {
        const { done, value } = await Promise.race([lector.read(), esperaAborto]);
        if (done) break;
        armar(atascoMs, 'atasco');
        resto += dec.decode(value, { stream: true });
        let nl;
        while ((nl = resto.indexOf('\n')) >= 0) {
          const linea = resto.slice(0, nl).trim();
          resto = resto.slice(nl + 1);
          if (!linea.startsWith('data:')) continue;
          const cuerpo = linea.slice(5).trim();
          if (!cuerpo || cuerpo === '[DONE]') continue;
          let j;
          try { j = JSON.parse(cuerpo); } catch { continue; }
          const d = ((((j.choices || [])[0] || {}).delta) || {}).content;
          if (d) { texto += d; if (alTrozo) alTrozo(d, sinFirma(texto)); }
        }
      }
      desarmar();
      proveedorUsado = 'frontera · flujo';
      const limpio = sinFirma(texto);
      if (!limpio.trim()) return { texto: 'NADA', error: 'respuesta vacía', ms: performance.now() - t0, prompt };
      // 19-dic-2026: en FLUJO no habia continuacion. Una respuesta cortada por
      // max_tokens (finish=length) acababa a mitad de palabra ("...es «Cifra").
      // Si no cierra con signo, se continua igual que en `responder` (2 intentos).
      const final = terminada(limpio) ? limpio : await completar(limpio, tope, (p, tp) => crudo(p, tp, paso));
      if (alTrozo) alTrozo('', final);
      return { texto: final, error: '', ms: performance.now() - t0, prompt };
    } catch (e) {
      desarmar();
      try { if (ctl) ctl.abort(); } catch { /* nada */ }
      const esCorte = e && e.name === 'AbortError';
      if (texto.trim()) {
        // corte A MITAD: ya hay texto en pantalla -> se devuelve lo recibido y se marca
        const parcial = sinFirma(texto);
        if (alTrozo) alTrozo('', parcial);
        return { texto: parcial, error: 'flujo cortado (' + (corte || 'tiempo excedido') + ')', ms: performance.now() - t0, prompt };
      }
      if (corte === 'cancelado') {
        // lo canceló el usuario (barge-in): no se arranca la cadena free, se acaba aquí
        return { texto: 'NADA', error: 'cancelado', ms: performance.now() - t0, prompt };
      }
      // sin texto todavía: como un fallo de frontera -> cadena free
      let alt = null;
      try { alt = await responder(prompt, { tope, paso }); } catch { alt = null; }
      if (alt && alt.texto && alt.texto !== 'NADA') {
        if (alTrozo) alTrozo(alt.texto, alt.texto);
        return alt;
      }
      return { texto: 'NADA', error: esCorte ? ('flujo: ' + (corte || 'tiempo excedido')) : String(e && e.message ? e.message : e), ms: performance.now() - t0, prompt };
    }
  }

  return {
    get proveedor() { return proveedor; },
    set proveedor(v) { proveedor = String(v || 'auto'); almacen.escribirTexto('lw_proveedor', proveedor); },
    get nodo() { return nodo; },
    set nodo(v) { nodo = String(v || ''); if (nodo) almacen.escribirTexto('lw_nodo', nodo); else almacen.borrar('lw_nodo'); },
    get estado() { return { proveedorUsado, motivoProveedor, cuota, continuaciones, llamadas, host: hostBueno }; },
    get hosts() { return hosts; },
    get alPaso() { return alPaso; },
    set alPaso(fn) { alPaso = typeof fn === 'function' ? fn : null; },
    reiniciarContinuaciones() { continuaciones = 0; },
    fetchTimeout, esRed, pideApi, tokenSesion, unModelo, cadenaFree, modeloRapido,
    crudo, completar, responder, responderFlujo, unirSinSolape, terminada,
  };
}
