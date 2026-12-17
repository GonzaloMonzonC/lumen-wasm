/* Motor M-Light (wasm) + corpus RAG + rutina.
 * - carga()   : trae corpus.json y la rutina, y prepara los globals ^RAG("doc",…)
 * - correr()  : ejecuta una rutina con globals y devuelve { r, v(k) }
 * - compila() : true si la rutina compila (para validar ediciones)
 * `wasm` es una FUNCIÓN que devuelve el módulo: se pide una instancia NUEVA por
 * ejecución (wasm puro; una instancia compartida guarda estado entre turnos). */
import { NL } from './util.js';

export function crearMotor({
  wasm,
  urlCorpus = '../rag/corpus.json',
  urlRutina = './voz.m',
  fetchImpl = (...a) => fetch(...a),
  ns = 'VOZ',
  entrada = 'D ^VOZ',
} = {}) {
  let porId = new Map();
  let corpus = [];
  let base = [];
  let rutina = '';
  let carga = { trozos: 0, docs: 0, ms: 0 };

  async function instancia() {
    const m = await wasm();
    if (m && typeof m.default === 'function') await m.default();
    return m;
  }

  async function cargar() {
    const t0 = performance.now();
    const datos = await (await fetchImpl(urlCorpus, { cache: 'no-cache' })).json();
    porId = new Map(datos.docs.map((d) => [d.id, d]));
    corpus = datos.docs;
    // 17-dic: meta por trozo (estado/fecha del .md) para el re-rank (c) y la
    // cabecera (a) de voz.m. Va en ns RAG con sub[0]="meta": rag_docs() solo lee
    // los globals con sub[0]="doc" y sub[2]="texto", asi que no los confunde.
    base = datos.docs.flatMap((d) => ([
      { ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x },
      { ns: 'RAG', subs: ['meta', d.id, 'e'], value: d.e || '' },
      { ns: 'RAG', subs: ['meta', d.id, 'f'], value: d.f || '' },
    ]));
    rutina = await (await fetchImpl(urlRutina, { cache: 'no-cache' })).text();
    carga = { trozos: datos.docs.length, docs: new Set(datos.docs.map((d) => d.url)).size, ms: performance.now() - t0 };
    return carga;
  }

  async function compila(textoRutina) {
    const m = await instancia();
    m.m_compile(String(textoRutina));
    return true;
  }

  /* Globals del turno: los base del corpus + los que ponga quien llama. */
  const globals = (extra = []) => [...base, ...extra];

  async function correr(textoRutina, gl, cb, cbUsuario) {
    const m = await instancia();
    const comp = m.m_compile(entrada);
    const r = JSON.parse(await m.m_execute_async(
      comp, JSON.stringify(gl), JSON.stringify({ [ns]: String(textoRutina) }), cb, cbUsuario));
    const v = (k) => {
      const g = (r.globals || []).find((x) => x.ns === ns && x.subs && x.subs[0] === k);
      return g ? g.value : '';
    };
    return { r, v };
  }

  /* Ejecuta una rutina SIN voz ni UI y con un modelo de mentira. Sirve para saber
   * si DEVUELVE algo: una rutina puede compilar y terminar sin escribir ^VOZ("out"). */
  async function correrSeca(textoRutina, pregunta = 'que es el digest recalculable', extra = []) {
    const respuestasSecas = [];
    const gl = globals([
      { ns, subs: ['in'], value: pregunta },
      { ns, subs: ['gen'], value: '0' },
      { ns, subs: ['dominio'], value: '1' },
      { ns, subs: ['dominioq'], value: '1' },
      { ns, subs: ['nt'], value: '0' },
      { ns, subs: ['focotxt'], value: '' },
      { ns, subs: ['focon'], value: '0' },
      { ns, subs: ['focoslugs'], value: '' },
      { ns, subs: ['intro'], value: '' },
      { ns, subs: ['largo'], value: 'normal' },
      ...extra,
    ]);
    const cb = async () => 'TONO: neutral' + NL + 'Respuesta de prueba del motor.';
    const cbUsuario = async (id, pregunta2) => { respuestasSecas.push(String(pregunta2 || '')); return 'sí'; };
    const { r, v } = await correr(textoRutina, gl, cb, cbUsuario);
    return { out: v('out'), via: v('via'), ctx: v('ctx'), html: v('html'), pregunta: respuestasSecas[0] || '', error: r.error };
  }

  return {
    ns, entrada,
    cargar, instancia, compila, correr, correrSeca, globals,
    get porId() { return porId; },
    get corpus() { return corpus; },
    get base() { return base; },
    get rutina() { return rutina; },
    set rutina(v) { rutina = String(v); },
    get carga() { return carga; },
  };
}
