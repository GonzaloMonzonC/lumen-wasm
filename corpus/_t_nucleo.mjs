// Banco del NÚCLEO en Node (sin Chrome, sin DOM): prueba que core/ es reutilizable.
// node _t_nucleo.mjs
import { crearAlmacen, almacenDeMemoria } from '../demo/voz/core/almacen.js';
import { crearMemoria, crearNotas, crearActa } from '../demo/voz/core/memoria.js';
import { crearCadena } from '../demo/voz/core/cadena.js';
import { crearSesion, esGenerica, esDominio, esDominioHilo, pidenIntro } from '../demo/voz/core/sesion.js';

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

/* ── almacén ─────────────────────────────────────────────────────────────── */
{
  const al = crearAlmacen(almacenDeMemoria());
  al.escribir('k', { a: 1 }); prueba('almacén: escribe y lee JSON', al.leer('k').a === 1);
  prueba('almacén: defecto si no hay clave', al.leer('nada', 'x') === 'x');
  al.borrar('k'); prueba('almacén: borra', al.leer('k') === null);
  al.escribirTexto('t', 'hola'); prueba('almacén: texto', al.leerTexto('t') === 'hola');
}

/* ── memoria / notas / acta ──────────────────────────────────────────────── */
{
  const al = crearAlmacen(almacenDeMemoria());
  const mem = crearMemoria({ almacen: al, max: 3, alPrompt: 2 });
  for (let i = 0; i < 5; i++) mem.guardar('u' + i, 'a' + i);
  prueba('memoria: recorta a max', mem.leer().turnos.length === 3 && mem.leer().turnos[0].u === 'u2');
  prueba('memoria: turnosAlPrompt coge los últimos', mem.turnosAlPrompt().length === 2 && mem.turnosAlPrompt()[1].u === 'u4');
  al.escribir('lw_voz_mem', { hist: 'U: vieja\nA: respuesta vieja' });
  prueba('memoria: migra el formato {hist}', mem.leer().turnos[0].u === 'vieja' && mem.leer().turnos[0].a === 'respuesta vieja');

  const notas = crearNotas({ almacen: al, max: 2 });
  notas.guardar('n1'); notas.guardar('n2'); notas.guardar('n2'); notas.guardar('n3');
  prueba('notas: sin duplicados y tope', JSON.stringify(notas.leer()) === '["n2","n3"]');

  const acta = crearActa({ almacen: al, docsDe: (id) => (id === 'adr/adr-006#0' ? { t: 'ADR-006' } : null) });
  const ctx = '— [adr/adr-006#0] (s=1.5) texto\n— [otro#3] (s=0.75) más';
  const docs = acta.docsDelCtx(ctx);
  prueba('acta: docsDelCtx saca título y % del mejor', docs[0].titulo === 'ADR-006' && docs[0].pct === 100 && docs[1].pct === 50);
  acta.registrar('¿qué?', { out: 'hola', via: 'rag+modelo', tono: 'neutral', ctx, total: 1200, tLLM: 800, prompts: ['p'], html: false }, { modelo: 'frontera', voz: 'navegador', locuciones: 3 });
  const l = acta.leer();
  prueba('acta: registra el turno', l.length === 1 && l[0].u === '¿qué?' && l[0].ms === 1200 && l[0].llamadas === 1 && l[0].docs.length === 2);
}

/* ── cadena: frontera, cuota, continuación (fetch de mentira) ────────────── */
{
  const al = crearAlmacen(almacenDeMemoria());
  let llamadas = 0;
  const fetchFake = async (url, op) => {
    llamadas++;
    if (String(url).includes('/v1/chat/completions')) {
      const body = JSON.parse(op.body);
      const esContinua = /Continúa EXACTAMENTE/.test(body.messages[0].content);
      const txt = esContinua ? 'y se termina aquí.' : 'Esto es una respuesta que se corta sin';
      return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: txt } }], restantes: 7, limite: 5, nodo: 'asus', model: 'ds' }) };
    }
    throw new Error('no debería llamar a la cadena free');
  };
  const cadena = crearCadena({ almacen: al, fetchImpl: fetchFake });
  prueba('cadena: terminada() detecta cortes', cadena.terminada('hola que tal') === false && cadena.terminada('hola.') === true);
  const r = await cadena.responder('[PASO:DOCS]pregunta', { tope: 500 });
  prueba('cadena: quita la marca [PASO:] del prompt', r.prompt === 'pregunta');
  prueba('cadena: responde por la frontera y CONTINÚA el corte', /aquí\.$/.test(r.texto) && cadena.estado.continuaciones === 1, r.texto);
  prueba('cadena: anota proveedor y cuota', /^frontera · asus/.test(cadena.estado.proveedorUsado) && cadena.estado.cuota.restantes === 7);
}

/* ── sesión: un turno completo con motor de mentira ──────────────────────── */
{
  const al = crearAlmacen(almacenDeMemoria());
  const memoria = crearMemoria({ almacen: al });
  const notas = crearNotas({ almacen: al });
  const acta = crearActa({ almacen: al });
  let vistos = null;
  const motor = {
    ns: 'VOZ', corpus: [{ id: 'architecture/que-es-lumen#0', x: 'LUMEN es...' }], base: [],
    globals: (extra) => extra,
    rutina: 'D ^VOZ',

    correr: async (rutina, gl, cb, cbUsuario) => {
      vistos = gl;
      const resp = await cb('id', 'prov', 'model', '[PASO:DOCS]prompt de prueba');
      return { r: { error: '' }, v: (k) => ({ out: 'respuesta de la rutina (' + resp + ')', via: 'rag+modelo', tono: 'neutral', ctx: '', html: '', notaNueva: 'aprendido' }[k] ?? '') };
    },
  };
  const cadenaStub = { responder: async () => ({ texto: 'NADA', error: '', ms: 5, prompt: 'p' }), estado: { proveedorUsado: 'frontera', continuaciones: 0 }, reiniciarContinuaciones() {} };
  const sesion = crearSesion({ motor, cadena: cadenaStub, memoria, notas, acta, voz: null, largo: () => 'normal', usarLLM: () => true, rutina: () => 'D ^VOZ' });
  const r = await sesion.preguntar('¿qué es LUMEN?');
  prueba('sesión: pasa la pregunta y la memoria a los globals', vistos.find((g) => g.subs[0] === 'in').value === '¿qué es LUMEN?' && vistos.find((g) => g.subs[0] === 'nt').value === '0');
  prueba('sesión: detecta dominio e intro de LUMEN', vistos.find((g) => g.subs[0] === 'dominio').value === '1' && vistos.find((g) => g.subs[0] === 'intro').value.includes('LUMEN es'));
  prueba('sesión: devuelve la salida de la rutina', r.out.startsWith('respuesta de la rutina') && r.via === 'rag+modelo');
  prueba('sesión: guarda memoria y nota', memoria.leer().turnos.length === 1 && notas.leer().includes('aprendido'));
  prueba('sesión: registra el acta', acta.leer().length === 1 && acta.leer()[0].u === '¿qué es LUMEN?');

  prueba('sesión: esGenerica', esGenerica('háblame de Lumen') === true && esGenerica('qué es el digest') === false);
  prueba('sesión: esDominio', esDominio('¿qué es la PDB?') === true && esDominio('capital de Francia') === false);
  prueba('sesión: pidenIntro solo con LUMEN', pidenIntro('¿qué es LUMEN?') === true && pidenIntro('¿qué es el digest?') === false);
  prueba('sesión: herencia solo con anáfora', esDominioHilo('¿y cómo se arregla eso?', { turnos: [{ u: 'qué es la PDB', a: 'x' }] }) === true
    && esDominioHilo('¿y cómo se arregla eso?', { turnos: [{ u: 'capital de Francia', a: 'x' }] }) === false);
}

/* ── cadena: FLUJO (streaming SSE) con fetch de mentira ──────────────────── */
{
  const al = crearAlmacen(almacenDeMemoria());
  let pidioStream = false;
  const fetchFlujo = async (url, op) => {
    const body = JSON.parse(op.body);
    pidioStream = body.stream === true;
    const sse = [
      'data: {"choices":[{"delta":{"role":"assistant"},"finish_reason":null}]}',
      '',
      'data: {"choices":[{"delta":{"content":"Hola "},"finish_reason":null}]}',
      '',
      'data: {"choices":[{"delta":{"content":"mundo."},"finish_reason":"stop"}],"usage":{"prompt_tokens":3,"completion_tokens":2}}',
      '',
      'data: [DONE]',
      '',
    ].join('\n');
    const bytes = new TextEncoder().encode(sse);
    const stream = new ReadableStream({ start(c) { c.enqueue(bytes.slice(0, 45)); c.enqueue(bytes.slice(45)); c.close(); } });
    return { ok: true, status: 200, body: stream };
  };
  const cadena = crearCadena({ almacen: al, fetchImpl: fetchFlujo });
  const vistos = [];
  const r = await cadena.responderFlujo('[PASO:DOCS]pregunta', { tope: 300, alTrozo: (d, acum) => vistos.push([d, acum]) });
  prueba('flujo: pide stream:true', pidioStream);
  prueba('flujo: quita la marca [PASO:]', r.prompt === 'pregunta');
  prueba('flujo: el texto completo es la suma de deltas', r.texto === 'Hola mundo.', r.texto);
  prueba('flujo: alTrozo se llama por cada delta (2 trozos)', vistos.filter((v) => v[0]).length === 2, JSON.stringify(vistos));
  prueba('flujo: el acumulado crece (sinFirma recorta el espacio final)', vistos[0][1] === 'Hola' && vistos[1][1] === 'Hola mundo.');
  prueba('flujo: estado = frontera · flujo', cadena.estado.proveedorUsado === 'frontera · flujo', cadena.estado.proveedorUsado);
}

/* ── flujo: TIEMPOS MÁXIMOS (corte y caída) ──────────────────────────────── */
{
  // 1) sin cabeceras -> salta el primer límite -> caída a la cadena free
  const al = crearAlmacen(almacenDeMemoria());
  const fetchColgado = async (url, op) => {
    if (url.includes('/api/session')) return { ok: true, status: 200, json: async () => ({ token: 'tok' }) };
    if (url.includes('chat-stream-demos')) return { ok: true, status: 200, text: async () => 'data: {"text":"Respuesta de la cadena free."}\n\n' };
    const body = JSON.parse(op.body || '{}');
    if (body.stream) {
      return new Promise((_, rech) => {
        if (op.signal) op.signal.addEventListener('abort', () => rech(Object.assign(new Error('x'), { name: 'AbortError' })));
      });
    }
    return { ok: false, status: 500, text: async () => 'x' };
  };
  const c1 = crearCadena({ almacen: al, fetchImpl: fetchColgado });
  const t1 = Date.now();
  const r1 = await c1.responderFlujo('pregunta', { tope: 200, primerByteMs: 80, atascoMs: 80, totalMs: 3000 });
  prueba('flujo: sin cabeceras corta y cae a la cadena free', r1.texto === 'Respuesta de la cadena free.' && (Date.now() - t1) < 2500, r1.texto.slice(0, 40));
}
{
  // 2) atasco a mitad: llega un trozo y luego nada -> se devuelve lo recibido con error
  const al = crearAlmacen(almacenDeMemoria());
  const fetchAtasco = async () => {
    let enviado = false;
    const stream = new ReadableStream({ pull(c) { if (!enviado) { enviado = true; c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"Hola "}}]}\n\n')); } /* luego nunca más */ } });
    return { ok: true, status: 200, body: stream };
  };
  const c2 = crearCadena({ almacen: al, fetchImpl: fetchAtasco });
  const r2 = await c2.responderFlujo('pregunta', { tope: 200, primerByteMs: 300, atascoMs: 90, totalMs: 3000 });
  prueba('flujo: atasco a mitad devuelve lo recibido', r2.texto === 'Hola', JSON.stringify(r2.texto));
  prueba('flujo: y marca el corte en error', /cortado/.test(r2.error), r2.error);
}
{
  // 3) total agotado aunque sigan llegando trozos lentos
  const al = crearAlmacen(almacenDeMemoria());
  const fetchLento = async () => {
    let timer = null;
    const stream = new ReadableStream({
      start(c) { timer = setInterval(() => { c.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"x"}}]}\n\n')); }, 40); },
      cancel() { clearInterval(timer); },
    });
    return { ok: true, status: 200, body: stream };
  };
  const c3 = crearCadena({ almacen: al, fetchImpl: fetchLento });
  const r3 = await c3.responderFlujo('pregunta', { tope: 200, primerByteMs: 500, atascoMs: 500, totalMs: 250 });
  prueba('flujo: total agotado corta aunque lleguen trozos', /total/.test(r3.error), r3.error);
  prueba('flujo: con el texto parcial recibido', r3.texto.length >= 1, 'len=' + r3.texto.length);
}

/* ── razonamiento: la opcion 'razonamiento' viaja como reasoning_effort (solo si se pide) ── */
{
  const al = crearAlmacen(almacenDeMemoria());
  let ultimo = null;
  const fetchVer = async (url, op) => {
    ultimo = JSON.parse(op.body || '{}');
    const sse = 'data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n';
    const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(sse)); c.close(); } });
    return { ok: true, status: 200, body: stream };
  };
  const c1 = crearCadena({ almacen: al, fetchImpl: fetchVer, razonamiento: 'none' });
  await c1.responderFlujo('p', { tope: 100 });
  prueba('razonamiento: el flujo manda reasoning_effort', ultimo && ultimo.reasoning_effort === 'none', JSON.stringify(ultimo && ultimo.reasoning_effort));

  const c2 = crearCadena({ almacen: crearAlmacen(almacenDeMemoria()), fetchImpl: fetchVer });
  await c2.responderFlujo('p', { tope: 100 });
  prueba('razonamiento: sin la opcion NO se manda reasoning_effort', ultimo && !('reasoning_effort' in ultimo), JSON.stringify(Object.keys(ultimo || {})));
}

/* ── signal: cancelacion externa (barge-in) → NADA + error 'cancelado', SIN cadena free ── */
{
  const al = crearAlmacen(almacenDeMemoria());
  const llamadas = [];
  const fetchColgado = async (url, op) => {
    llamadas.push(String(url));
    return new Promise((_, rech) => { if (op.signal) op.signal.addEventListener('abort', () => rech(Object.assign(new Error('x'), { name: 'AbortError' }))); });
  };
  const c = crearCadena({ almacen: al, fetchImpl: fetchColgado });
  const ac = new AbortController();
  setTimeout(() => ac.abort(), 40);
  const r = await c.responderFlujo('pregunta', { tope: 200, signal: ac.signal, totalMs: 5000 });
  prueba('signal: cancelado -> NADA con error cancelado', r.texto === 'NADA' && r.error === 'cancelado', JSON.stringify({ t: r.texto, e: r.error }));
  prueba('signal: cancelado NO arranca la cadena free', llamadas.length === 1, JSON.stringify(llamadas));
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);
