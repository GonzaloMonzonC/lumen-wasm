/* La sesión: un TURNO de conversación.
 * Arma los globals de la rutina (memoria, foco, intro, notas), la ejecuta en el
 * motor, responde por la cadena (con continuación) y cierra: guarda memoria,
 * registra el acta y avisa de los huecos. No toca DOM. */
import { NL, palabras } from './util.js';

/* Palabras sin contenido: las usa pidenIntro y esGenerica. */
const VACIAS = new Set(['oye', 'hablame', 'cuentame', 'dime', 'explica', 'explicame', 'resume',
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'que', 'es', 'son',
  'sobre', 'en', 'para', 'por', 'y', 'o', 'me', 'mi', 'tu', 'lo', 'al', 'como', 'algo',
  'cosas', 'tema', 'esto', 'eso', 'hay', 'esta', 'este']);

/* La intro de LUMEN solo se mete cuando la pregunta va de QUÉ ES LUMEN. */
export function pidenIntro(q) {
  const ws = palabras(q);
  const hablaLumen = ws.includes('lumen');
  const resto = ws.filter((x) => !VACIAS.has(x) && x !== 'lumen' && x !== 'protocol' && x !== 'protocolo');
  const def = /que es|lo que es|what is|define|defineme|definicion/.test(
    String(q).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  return hablaLumen && (def || resto.length === 0);
}

/* ¿La pregunta va de LUMEN? Decide si se avisa en voz alta de que algo no está documentado. */
export const TERMINOS_DOMINIO = /\b(lumen|pdb|m-?light|mvm|mumps|nodo|nodos|flota|corpus|rag|digest|faro|ddp|edge|worker|protocolo|wasm|mesh|kanban)\b/i;
export const esDominio = (q) => TERMINOS_DOMINIO.test(String(q || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
const CAMBIA_TEMA = /cambi(?:emos|a|ando) de tema|otra (?:cosa|pregunta|historia)|dejando (?:eso|esto) a un lado|hablando de otra cosa|(?:nuevo|otro) tema/i;
export const esCambioTema = (q) => CAMBIA_TEMA.test(String(q || '').toLowerCase());
const ANAFORAS = new Set(['eso', 'esto', 'aquello', 'mismo', 'ahi', 'entonces', 'esos', 'esas', 'ese', 'esa']);
export const esAnafora = (q) => {
  const ws = palabras(String(q || ''));
  if (ws.some((w) => ANAFORAS.has(w))) return true;
  const t = String(q || '').trim().toLowerCase().replace(/^[¿? ]+/, '');
  return /^y +(si|como|que|por|para|cuando|donde)/.test(t) || /^y +si +/.test(t);
};
export const esDominioHilo = (q, mem) => {
  if (esDominio(q)) return true;
  const texto = String(q || '');
  if (!esAnafora(texto)) return false;             // pregunta con tema propio: no hereda
  if (CAMBIA_TEMA.test(texto)) return false;       // cambio de tema explícito: corta
  return mem && mem.turnos ? mem.turnos.slice(-2).some((t) => esDominio(t.u)) : false;
};

export function esGenerica(q) {
  const ws = palabras(q);
  const contenido = ws.filter((x) => !VACIAS.has(x));
  const deHablar = ws.some((w) => ['hablame', 'cuentame', 'explica', 'explicame', 'resume', 'describe', 'dime'].includes(w));
  return contenido.length === 0 || (deHablar && contenido.length <= 2);
}

export function crearSesion({
  motor, cadena, memoria, notas, acta, voz,
  largo = () => 'normal',                 // 'corta' | 'normal' | 'extensa'
  usarLLM = () => true,                   // ¿se llama al modelo o 'NADA'?
  rutina = () => motor.rutina,            // texto de la rutina a ejecutar
  foco = () => ({ txt: '', n: 0, slugs: '' }),
  preguntarUsuario = async () => '',      // (pregunta) → respuesta (modal / prompt)
  registrarHueco = null,                  // (entrada, via) → void (aviso de hueco, sin bloquear)
  introId = 'architecture/que-es-lumen#',
  alPrompt = 4,
} = {}) {
  const TURNOS_HUECO = new Set(['sin-documentar', 'fuera-del-corpus', 'charla-sin-docs']);
  const introTxt = () => {
    const d = motor.corpus.find((x) => x.id.startsWith(introId));
    return d ? d.x : '';
  };

  async function preguntar(entrada, opciones = {}) {
    const mem = opciones.memoria || memoria.leer();
    const turnosAlPrompt = (mem.turnos || []).slice(-alPrompt);
    const f = foco();
    const notasAhora = notas.leer();
    const gl = motor.globals([
      { ns: motor.ns, subs: ['in'], value: entrada },
      { ns: motor.ns, subs: ['gen'], value: esGenerica(entrada) ? '1' : '0' },
      { ns: motor.ns, subs: ['dominio'], value: esDominioHilo(entrada, mem) ? '1' : '0' },
      // dominio de la pregunta SOLA (sin herencia): solo decide la FRASE de espera
      { ns: motor.ns, subs: ['dominioq'], value: esDominio(entrada) ? '1' : '0' },
      // ?historial: la rutina solo deja viajar los turnos sin puntuar (los 2 ultimos) si la
      // pregunta se APOYA en lo anterior (anáfora) o es corta (seguimiento típico: «¿y
      // cuánto tarda?»). Con «cambiemos de tema» no viaja historia ninguna (17-dic).
      { ns: motor.ns, subs: ['anafora'], value: (esAnafora(entrada) || palabras(entrada).length <= 4) ? '1' : '0' },
      { ns: motor.ns, subs: ['cambiatema'], value: esCambioTema(entrada) ? '1' : '0' },
      { ns: motor.ns, subs: ['nt'], value: String(turnosAlPrompt.length) },
      ...turnosAlPrompt.flatMap((t, i) => ([
        { ns: motor.ns, subs: ['turno', String(i + 1), 'u'], value: String(t.u) },
        { ns: motor.ns, subs: ['turno', String(i + 1), 'a'], value: String(t.a) },
      ])),
      { ns: motor.ns, subs: ['focotxt'], value: f.txt || '' },
      { ns: motor.ns, subs: ['focon'], value: String(f.n || 0) },
      { ns: motor.ns, subs: ['focoslugs'], value: f.slugs || '' },
      { ns: motor.ns, subs: ['intro'], value: pidenIntro(entrada) ? introTxt() : '' },
      { ns: motor.ns, subs: ['largo'], value: largo() },
      { ns: motor.ns, subs: ['nNotas'], value: String(notasAhora.length) },
      ...notasAhora.map((nota, i) => ({ ns: motor.ns, subs: ['nota', String(i + 1)], value: nota })),
    ]);

    const prompts = [];
    let tLLM = 0;
    let errorModelo = '';
    const usar = opciones.usarLLM ?? usarLLM();
    // tope de tokens de salida: 19-dic-2026 — si la pregunta pide LISTA/ENUMERACION
    // (o "todos los/cada uno"), sube a 1400: la lista de ADR (9+1 lineas) se cortaba
    // a mitad con 700. El worker admite hasta 2000 (asus-llm Math.min(2000,...)).
    const PIDE_LISTA = /(lista|listado|enumera|enumerame|enumérame|todos los|todas las|cada uno|cuáles|cuales)/i;
    const tope = () => {
      const base = largo() === 'extensa' ? 700 : largo() === 'corta' ? 400 : 800;
      return PIDE_LISTA.test(String(entrada || '')) ? Math.max(base, 1400) : base;
    };
    // flujo (streaming): si se pasa alTrozo, se responde por SSE y se avisa por trozos
    const flujo = typeof opciones.alTrozo === 'function' ? opciones.alTrozo : null;

    const cb = async (id, prov, model, promptCrudo) => {
      // la marca de fase la pone el MOTOR al principio del prompt: se quita (el
      // modelo no debe verla) y se usa para decir en voz alta en qué se está
      let prompt = String(promptCrudo || '');
      const mm = prompt.match(/^\[PASO:([A-Z]+)\]/);
      if (mm) { if (voz) voz.decirPaso(mm[1]); prompt = prompt.slice(mm[0].length); }
      prompts.push(prompt);
      if (!usar) return 'NADA';
      const paso = (clave, forzar) => { if (voz) voz.decirPaso(clave, forzar); };
      const res = flujo
        ? await cadena.responderFlujo(prompt, { tope: tope(), paso, alTrozo: flujo, ...(opciones.tiemposFlujo || {}), ...(opciones.signal ? { signal: opciones.signal } : {}) })
        : await cadena.responder(prompt, { tope: tope(), paso });
      tLLM += res.ms || 0;
      if (res.error) errorModelo = res.error;
      return res.texto;
    };
    const cbUsuario = async (id, pregunta) => {
      const r = await preguntarUsuario(pregunta, { sub: 'La rutina ha parado aquí y espera tu respuesta.' });
      return String(r || '');
    };

    const t0 = performance.now();
    if (voz) voz.nLocuciones = 0;
    if (cadena.reiniciarContinuaciones) cadena.reiniciarContinuaciones();
    const { r, v } = await motor.correr(rutina(), gl, cb, cbUsuario);
    const total = performance.now() - t0;

    memoria.guardar(entrada, v('out'));
    const via = String(v('via'));
    if (registrarHueco && TURNOS_HUECO.has(via)) { try { registrarHueco(entrada, via); } catch { /* no rompe el turno */ } }
    notas.guardar(v('notaNueva'));

    const est = voz ? voz.estado : null;
    const salida = {
      out: v('out'), ctx: v('ctx'), via, tono: v('tono'), aviso: v('aviso'), html: v('html'),
      error: r.error, total, tLLM, prompts, errorModelo,
      continuaciones: cadena.estado ? cadena.estado.continuaciones : 0,
    };
    if (acta) {
      try {
        acta.registrar(entrada, salida, {
          modelo: cadena.estado ? cadena.estado.proveedorUsado : '',
          voz: est ? (est.motor + (est.motor === 'ecos' ? ' · ' + est.vozEco : '')) : '',
          locuciones: est ? est.nLocuciones : 0,
        });
      } catch { /* el acta no rompe el turno */ }
    }
    return salida;
  }

  return { preguntar };
}
