/* Voz: TTS del ecosistema (mp3 con colchón de silencio) y voz del navegador de
 * reserva, con la cadena de bloques del director, modo eco, pausa/parada y las
 * frases de espera por paso.
 *
 * Todo lo que en la página era globals + `$('meta')` está aquí en un cierre con
 * dependencias inyectadas (speech, Utterance, AudioCtx, almacén, callbacks de UI). */
import { limpiarTodo, paraVoz } from '../texto.js';
import { crearSelector } from '../frases.js';
import { segmentar, prosodiaFrase, paraElOido, PITCH_CITA_SIN_VOZ } from '../director.js';
import { NL, palabras } from './util.js';

const MULETILLAS = ['Pues mira,', 'A ver, te digo,', 'Vale, mira,', 'Pues, a ver,'];
const TONOS = {
  neutral:    { rate: 1.0,  pitch: 1.0,  pausa: 140 },
  entusiasta: { rate: 1.04, pitch: 1.14, pausa: 110 },
  serio:      { rate: 0.96, pitch: 0.90, pausa: 180 },
  duda:       { rate: 0.94, pitch: 1.05, pausa: 220 },
};
const MAX_TROZO_TTS = 600;
const SEPARACION_TTS = 700;
const ECO_MIN = 2, ECO_VENTANA_MS = 8000;
const RELLENOS = [
  'Déjame mirarlo.',
  'Voy a ello.',
  'Un momento, lo busco en la documentación.',
  'A ver qué dicen los documentos.',
  'Lo consulto y te digo.',
];
const NOMBRES_MASC = /pablo|jorge|diego|álvaro|alvaro|raúl|raul|carlos|miguel|enrique|juan|gonzalo|aquila|néstor|nestor|javier|sirio|alex|alonso|mateo|andres|andrés|felipe|joaquin|joaquín/i;
const LATAM = /^es[-_](MX|AR|US|CO|CL|PE|VE|UY|SV|NI|PA|GQ|PR|DO|EC|BO|CR|GT|HN|PY|CU)/i;

export function crearVoz({
  almacen,
  pideApi,                                  // (ruta, opciones, ms) con caída de host
  ttsUrl = '/api/ecos/voz',
  speech = typeof window !== 'undefined' ? window.speechSynthesis : null,
  Utterance = typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null,
  AudioCtx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null,
  AudioCtor = typeof window !== 'undefined' ? window.Audio : null,
  busqueda = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams(''),
  onMeta = () => {},                        // línea de estado (sustituye $('meta').textContent)
  onPausa = () => {},                       // (pausada) → pintar el botón
  onHablando = () => {},                    // (bool) → pintar el botón «parar»
  onAvisoVoz = () => {},                    // (mostrar) → cartel de «pulsa para activar la voz»
  dicho = () => '',                         // texto del campo de entrada
  pregunta = () => '',                      // última pregunta (para BM25 de las frases de espera)
  vozInicial = '',
  modoTtsInicial = null,
  culturaInicial = null,
  rateInicial = null,
  colchonInicial = null,
} = {}) {
  /* ── estado ─────────────────────────────────────────────────────────────── */
  let motorVoz = 'navegador';      // 'navegador' | 'ecos' | 'silencio'
  let ttsReal = true;              // mp3 del ecosistema disponible
  let fallosTTS = 0;               // 3 seguidos → se deja el mp3 por esta sesión
  let motivoTTS = '';
  let motorUsado = '';
  let motorCaliente = false;
  let vozEco = vozInicial || (() => {
    const q = busqueda.get('voz');
    if (q) { almacen.escribirTexto('lw_voz_eco', q); return q; }
    return almacen.leerTexto('lw_voz_eco', 'nestor');
  })();
  let vozNav = almacen.leerTexto('lw_voz_nav', '');
  let vozUsada = '';
  let vozDesbloqueada = false;
  let avisoVozVisto = false;
  let cadenaVoz = 0;
  let nLocuciones = 0;
  let colaPendiente = null;
  /* Cola de bloques mp3: hablar(..., {encolar:true}) mientras suena la voz se ENCOLA aquí.
   * Antes cada llamada subía cadenaVoz y lanzaba su audio sin parar el anterior → dos voces
   * a la vez cuando el live habla frase a frase (visto 16-dic en ?motor=ecos).            */
  const colaEcos = [];
  let cultura = culturaInicial || (almacen.leerTexto('lw_cultura', '') || 'es');
  const FRASES = crearSelector(undefined, { cultura });
  let lineaDicha = '', tFinVoz = 0, hablando = false;
  let cortarPalabra = false, pararPalabraTimer = 0, cortarPalabraCb = null;
  let pasoDicho = '';
  let pasosCallados = false;   // tras un corte («Parar voz»/barge-in): ni frases de espera
  let muletilla = 0;
  let vozCitaNombre = almacen.leerTexto('lw_voz_cita', '');
  let reproductor = null;
  let pausada = false;
  let ctxAudio = null;
  let turnoTTS = Promise.resolve();
  let ultimaPeticionTTS = 0;
  let turnoRelleno = 0;
  let modeTtsCache = null;

  const MODOS_TTS = ['frase', 'frase-lead', 'eco', 'bloque', 'bloque-lead'];
  const modeTts = () => {
    if (modeTtsCache) return modeTtsCache;
    const q = busqueda.get('tts');
    if (q && MODOS_TTS.includes(q)) { almacen.escribirTexto('lw_tts', q); modeTtsCache = q; return q; }
    const g = almacen.leerTexto('lw_tts', '');
    modeTtsCache = MODOS_TTS.includes(g) ? g : 'frase';
    return modeTtsCache;
  };
  const RATE_ECOS = (() => {
    const q = Number(busqueda.get('rate'));
    if (q >= 0.8 && q <= 1.3) { almacen.escribirTexto('lw_rate_ecos', String(q)); return q; }
    const g = Number(almacen.leerTexto('lw_rate_ecos', ''));
    return (g >= 0.8 && g <= 1.3) ? g : 1.12;
  })();
  const COLCHON_MS = (() => {
    const q = Number(busqueda.get('colchon'));
    if (q > 0) { almacen.escribirTexto('lw_colchon', String(q)); return q; }
    const g = Number(almacen.leerTexto('lw_colchon', ''));
    return g > 0 ? g : 400;
  })();

  const meta = (t) => { try { onMeta(String(t)); } catch { /* la UI no rompe la voz */ } };
  const fijarHablando = (v) => { hablando = v; try { onHablando(!!v); } catch { /* nada */ } };

  /* ── iOS Safari: speechSynthesis exige un GESTO en el mismo tick ───────────
   * En iOS la voz no arranca si `speak()` se llama después de un `await` o de un
   * `setTimeout`: el permiso del gesto caduca. Por eso hasta ahora, en el iPhone,
   * se oía el relleno («a ver, déjame mirarlo…» — va en el clic) y luego NADA:
   * ni la respuesta de la demo ni la de /live (llegan tras esperar a la red).
   * Arreglo: una sesión de voz «confiable» (un speak silencioso dentro del gesto,
   * el truco de easy-speech) y, en iOS, arrancar la voz de forma SÍNCRONA: nada
   * de setTimeout(60) por medio.                                                   */
  const esIOS = (() => {
    try {
      const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
      if (/iP(hone|ad|od)/.test(ua)) return true;
      // iPadOS 13+ se anuncia como Macintosh pero con táctil
      if (/Macintosh/i.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document) return true;
      return false;
    } catch { return false; }
  })();
  let sesionVoz = false;   // ya se hizo un speak dentro de un gesto (iOS lo exige)
  function armarSesionVoz() {
    // solo iOS lo necesita: en Chrome/Firefox es un speak vacío que ensucia la cadencia
    if (!esIOS || sesionVoz || !speech || !Utterance || motorVoz === 'silencio') return;
    sesionVoz = true;
    try {
      const u = new Utterance(' ');
      u.lang = 'es-ES'; u.volume = 0; u.rate = 2;
      speech.speak(u);
    } catch { /* nada */ }
  }

  /* ── anti-eco por partes ──────────────────────────────────────────────────
   * El micro oye lo que el altavoz está diciendo (o lo que acaba de decir). Se
   * compara por palabras y se recorta solo la parte que es eco.                 */
  function partirEco(oido, linea, parcial = false) {
    const h = palabras(oido), s = palabras(linea);
    if (h.length < ECO_MIN || !s.length) return { eco: '', resto: oido, n: 0 };
    let idx = 0, casan = 0;
    for (let k = 0; k < h.length; k++) {
      const w = h[k], ult = k === h.length - 1;
      let j = idx, hit = -1;
      for (; j < s.length; j++) {
        const sw = s[j];
        // en un parcial del dictado la ultima palabra puede venir a medias
        // («recal» de «recalculable»): se tolera prefijo SOLO en la ultima.
        if (sw === w || (parcial && ult && w.length >= 2 && sw.length >= 2
          && (sw.indexOf(w) === 0 || w.indexOf(sw) === 0))) { hit = j; break; }
      }
      if (hit < 0) break;
      idx = hit + 1; casan++;
    }
    // menos de ECO_MIN palabras casadas NO es eco (una palabra esta en casi todo)
    if (casan < ECO_MIN) return { eco: '', resto: oido, n: 0 };
    return { eco: h.slice(0, casan).join(' '), resto: h.slice(casan).join(' '), n: casan };
  }
  const partir = (oido) => (performance.now() - tFinVoz > ECO_VENTANA_MS)
    ? { eco: '', resto: oido, n: 0 } : partirEco(oido, lineaDicha);

  /* ── TTS del ecosistema (mp3) ────────────────────────────────────────────── */
  const cacheTTS = new Map();   // (voz + texto) → {url, kb, ...}
  const VOZ_POR_TONO = {};
  const vozParaTono = (tono) => VOZ_POR_TONO[String(tono || '').trim().toLowerCase()] || vozEco;

  async function audioDe(texto, voz) {
    const v = voz || vozEco;
    const clave = v + '|' + texto.trim();
    if (cacheTTS.has(clave)) return cacheTTS.get(clave);
    const r = await pideApi(ttsUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: texto.trim(), speaker: v, formato: 'mp3' }),
    }, 20000);
    if (!r.ok) throw new Error('tts HTTP ' + r.status);
    const tipo = (r.headers.get('content-type') || '').toLowerCase();
    let url, seg = 0, prov = 'ecos', kb;
    if (tipo.includes('json')) {
      const d = await r.json();
      if (!d.audio_data) throw new Error('tts sin audio');
      const bin = atob(d.audio_data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
      seg = d.duration_seconds || 0; prov = d.provider || 'ecos'; kb = Math.round(bytes.length / 1024);
    } else {
      const blob = await r.blob();
      url = URL.createObjectURL(blob); kb = Math.round(blob.size / 1024);
    }
    const res = { url, seg, kb, prov, voz: v };
    cacheTTS.set(clave, res);
    return res;
  }

  const pintarPausa = () => { try { onPausa(pausada); } catch { /* nada */ } };
  const reiniciarPausa = () => { pausada = false; pintarPausa(); };
  const pararAudio = () => { if (reproductor) { try { reproductor.pause(); } catch { /* nada */ } reproductor = null; } };

  function pausarLaVoz() {
    if (reproductor) {
      if (reproductor.paused) { const p = reproductor.play(); if (p && p.catch) p.catch(() => {}); pausada = false; }
      else { try { reproductor.pause(); } catch { /* nada */ } pausada = true; }
      pintarPausa(); return;
    }
    if (!speech) return;
    if (pausada) {
      try { speech.resume(); } catch { /* nada */ }
      pausada = false; pintarPausa();
      if (colaPendiente) {
        const p = colaPendiente; colaPendiente = null;
        hablarBloques(p.bloques, p.i, p.token, p.sinEco, p.alTerminar);
      }
      return;
    }
    if (!speech.speaking) {
      meta('No hay voz sonando: no hay nada que pausar.');
      return;
    }
    try { speech.pause(); } catch { /* nada */ }
    pausada = true; pintarPausa();
    setTimeout(() => {
      if (pausada && !speech.paused) {
        pausada = false; pintarPausa();
        meta('Este navegador no deja pausar la voz: usa «parar la voz».');
      }
    }, 450);
  }

  function pararLaVoz() {
    cortarPalabra = false;
    clearTimeout(pararPalabraTimer);
    cortarPalabraCb = null;
    try { if (speech) speech.cancel(); } catch { /* nada */ }
    cadenaVoz++;
    colaPendiente = null;
    colaEcos.length = 0;
    pararAudio();
    hablando = false;
    tFinVoz = performance.now();
    try { onHablando(false); } catch { /* nada */ }
    reiniciarPausa();
  }

  /* Corte «limpio»: parar AL ACABAR de leer la palabra que suena. La API de voz no
   * tiene «para en fin de palabra», pero emite `boundary` al EMPEZAR cada palabra:
   * se corta en el siguiente boundary (la palabra en curso ya se ha dicho entero).
   * Red de seguridad: si el motor no emite boundaries, corta a los 700 ms.          */
  function terminarCortePalabra() {
    cortarPalabra = false;
    clearTimeout(pararPalabraTimer);
    const cb = cortarPalabraCb;
    cortarPalabraCb = null;
    pararLaVoz();
    if (cb) { try { cb(); } catch { /* nada */ } }
  }
  function pararAlAcabarPalabra(cb = null) {
    cortarPalabraCb = typeof cb === 'function' ? cb : null;
    if (!hablando) { terminarCortePalabra(); return; }
    cortarPalabra = true;
    clearTimeout(pararPalabraTimer);
    pararPalabraTimer = setTimeout(() => { if (cortarPalabra) terminarCortePalabra(); }, 700);
  }

  /* El arranque que suena a «fade in» es la rampa del dispositivo de audio: se le
   * mete DELANTE un colchón de silencio para que se coma el silencio, no la palabra. */
  async function reproducirConColchon(url, rate) {
    if (!AudioCtx) throw new Error('sin Web Audio');
    ctxAudio = ctxAudio || new AudioCtx();
    if (ctxAudio.state === 'suspended') await ctxAudio.resume();
    const crudo = await (await fetch(url)).arrayBuffer();
    const audio = await ctxAudio.decodeAudioData(crudo);
    const silencio = ctxAudio.createBuffer(1, Math.ceil(ctxAudio.sampleRate * COLCHON_MS / 1000), ctxAudio.sampleRate);
    const arranca = ctxAudio.currentTime + 0.05;
    const colchon = ctxAudio.createBufferSource();
    colchon.buffer = silencio;
    colchon.connect(ctxAudio.destination);
    colchon.start(arranca);
    const fuente = ctxAudio.createBufferSource();
    fuente.buffer = audio;
    fuente.playbackRate.value = rate;
    fuente.connect(ctxAudio.destination);
    fuente.start(arranca + silencio.duration);
    return new Promise((resolve) => {
      fuente.onended = () => { hablando = false; tFinVoz = performance.now(); resolve(true); };
      hablando = true;
      reproductor = { pause: () => { try { fuente.stop(); colchon.stop(); } catch { /* nada */ } } };
    });
  }

  async function hablarReal(texto, tono) {
    const tt = String(tono || '').trim();
    const t = TONOS[tt] || TONOS.neutral;
    const rate = Math.max(0.9, Math.min(1.1, t.rate));
    const vozTurno = vozParaTono(tt);
    vozUsada = vozTurno;
    const { url } = await audioDe(texto, vozTurno);
    try {
      return await reproducirConColchon(url, rate);
    } catch (e) {
      if (!AudioCtor) throw e;
      return new Promise((resolve, reject) => {
        const a = new AudioCtor(url);
        reproductor = a;
        a.playbackRate = rate;
        a.onended = () => { hablando = false; tFinVoz = performance.now(); resolve(true); };
        a.onerror = () => { hablando = false; reject(new Error('no se pudo reproducir')); };
        hablando = true;
        a.play().catch(() => reject(new Error('el navegador bloqueó el audio')));
      });
    }
  }

  /* ── voz del navegador (reserva) ─────────────────────────────────────────── */
  const conMuletilla = (t) => MULETILLAS[muletilla++ % MULETILLAS.length] + ' ' + t;
  const vocesEspanolas = () => ((speech && speech.getVoices && speech.getVoices()) || []).filter((v) => /^es/i.test(v.lang));
  function vozCita() {
    const principal = vozEspanola();
    const otras = vocesEspanolas().filter((v) => !principal || v.name !== principal.name);
    if (!otras.length) return null;
    if (vozCitaNombre) { const e = otras.find((v) => v.name === vozCitaNombre); if (e) return e; }
    return otras.find((v) => NOMBRES_MASC.test(v.name)) || otras.find((v) => LATAM.test(v.lang)) || otras[0];
  }
  function vozEspanola() {
    const vs = vocesEspanolas();
    if (vozNav) { const e = vs.find((v) => v.name === vozNav); if (e) return e; }
    return vs.find((v) => /natural|neural|premium/i.test(v.name))
      || vs.find((v) => /google/i.test(v.name))
      || vs.find((v) => /^es[-_]ES/i.test(v.lang))
      || vs.find((v) => /^es[-_]MX/i.test(v.lang))
      || vs[0];
  }

  function hablar(texto, tono, opciones = {}) {
    if (motorVoz === 'silencio') { lineaDicha = texto; hablando = false; tFinVoz = performance.now(); return; }
    if (motorVoz === 'ecos' && ttsReal && !opciones.forzarNavegador) {
      const dicho2 = texto;
      lineaDicha = (opciones.encolar && lineaDicha ? lineaDicha + ' ' : '') + dicho2;
      const bloques = trocearBloques(segmentar(paraElOido(dicho2), {}));
      if (!bloques.length) { hablando = false; tFinVoz = performance.now(); return; }
      motorUsado = 'mp3';
      if (opciones.encolar && (hablando || colaEcos.length)) {
        colaEcos.push({ bloques, tono });   // sigue la ristra sin abrir otra cadena
        return;
      }
      colaEcos.length = 0;
      colaEcos.push({ bloques, tono });
      cadenaVoz++;
      colaPendiente = null;
      if (!opciones.encolar) pararAudio();
      hablarSiguienteEcos(cadenaVoz);
      return;
    }
    hablarNavegador(texto, tono, opciones);
  }

  function hablarNavegador(texto, tono, opciones = {}) {
    if (!speech || !Utterance) return;
    motorUsado = 'navegador';
    const dicho2 = opciones.sinMuletilla ? texto : conMuletilla(texto);
    texto = dicho2;
    // Lo que se oye DE VERDAD: con `refuerzo` la primera palabra se repite delante
    // («Perfecto Perfecto, ya lo tengo aquí.»). Si lineaDicha no lo refleja, el eco
    // transcrito («perfecto perfecto ya lo tengo») no casa y se toma por del usuario.
    let dichoLinea = dicho2;
    if (opciones.refuerzo) {
      const corte = dicho2.indexOf(' ');
      const w = corte > 0 ? dicho2.slice(0, corte) : dicho2;
      dichoLinea = w + ' ' + dicho2;
    }
    lineaDicha = (opciones.encolar && lineaDicha ? lineaDicha + ' ' : '') + dichoLinea;
    const t = TONOS[String(tono || '').trim()] || TONOS.neutral;

    const arrancar = () => {
      // hablarNavegador difiere el arranque 60 ms (setTimeout) y decirPaso pudo llamarse
      // ANTES de pulsar parar (motor aún navegador): si ya está en silencio, no se habla
      if (motorVoz === 'silencio') { hablando = false; tFinVoz = performance.now(); return; }
      try {
        let textoVoz = texto;
        if (opciones.refuerzo) {
          const corte = textoVoz.indexOf(' ');
          const w = corte > 0 ? textoVoz.slice(0, corte) : textoVoz;
          textoVoz = w + ' ' + textoVoz;
        }
        const bloques = segmentar(paraElOido(textoVoz), { rate: t.rate, pitch: t.pitch });
        if (!bloques.length) { hablando = false; tFinVoz = performance.now(); return; }
        if (speech.paused) { try { speech.resume(); } catch { /* nada */ } }
        reiniciarPausa();
        hablando = true;
        try { onHablando(true); } catch { /* nada */ }
        cadenaVoz++;
        colaPendiente = null;
        hablarBloques(bloques, 0, cadenaVoz, !!opciones.refuerzo,
          typeof opciones.alTerminar === 'function' ? opciones.alTerminar : null);
      } catch (e) { hablando = false; }
    };

    if (opciones.encolar) { arrancar(); return; }
    speech.cancel();
    // En iOS el setTimeout hace caducar el gesto: el speak ya no vale y la respuesta
    // se queda muda (solo sonaba el relleno, que va sin timer). En iOS: síncrono.
    if (esIOS) { arrancar(); } else { setTimeout(arrancar, 60); }
    tFinVoz = performance.now();
  }

  /* Copia redundante del arranque, para que la rampa del dispositivo se coma ESA. */
  function ecoPrimera(frase) {
    const t = String(frase);
    const corte = t.indexOf(' ');
    if (corte < 1) return t;
    const w = t.slice(0, corte);
    const frag = w.length <= 5 ? w : w.slice(0, 4);
    return frag + ' ' + t;
  }

  function trocearBloques(bloques) {
    const salida = [];
    for (const b of bloques) {
      let actual = [], largo = 0;
      const cerrar = () => { if (actual.length) salida.push({ ...b, frases: actual }); actual = []; largo = 0; };
      for (const f of b.frases) {
        if (largo && largo + f.length > MAX_TROZO_TTS) cerrar();
        actual.push(f); largo += f.length + 1;
      }
      cerrar();
    }
    return salida;
  }

  async function pedirAudio(texto, voz, intento = 1) {
    const hueco = Math.max(0, SEPARACION_TTS - (performance.now() - ultimaPeticionTTS));
    if (hueco) await new Promise((r) => setTimeout(r, hueco));
    ultimaPeticionTTS = performance.now();
    try {
      return await audioDe(texto, voz);
    } catch (e) {
      const m = String(e && e.message ? e.message : e);
      if (/429|limite/.test(m) && intento < 2) {
        await new Promise((r) => setTimeout(r, 2000 * intento));
        ultimaPeticionTTS = performance.now();
        return pedirAudio(texto, voz, intento + 1);
      }
      throw e;
    }
  }
  function pedirAudioEnCola(texto, voz) {
    const siguiente = turnoTTS.then(() => pedirAudio(texto, voz));
    turnoTTS = siguiente.catch(() => {});
    return siguiente;
  }

  /* Saca el siguiente bloque de la cola mp3 y lo habla (encadena llamadas encolar:true). */
  function hablarSiguienteEcos(token) {
    if (token !== cadenaVoz) return;
    const sig = colaEcos.shift();
    if (!sig) {
      hablando = false; tFinVoz = performance.now();
      try { onHablando(false); } catch { /* nada */ }
      reiniciarPausa();
      return;
    }
    hablarBloquesEcos(sig.bloques, 0, token, sig.tono);
  }

  async function hablarBloquesEcos(bloques, i, token, tono, reintento = 0) {
    if (token !== cadenaVoz) return;
    if (i >= bloques.length) {
      if (colaEcos.length) { hablarSiguienteEcos(token); return; }
      hablando = false; tFinVoz = performance.now();
      try { onHablando(false); } catch { /* nada */ }
      reiniciarPausa();
      return;
    }
    const b = bloques[i];
    const texto = b.frases.join(' ');
    const tt = String(tono || '').trim();
    const t = TONOS[tt] || TONOS.neutral;
    const rate = Math.max(0.85, Math.min(1.2, t.rate)) * RATE_ECOS;
    const vozBloque = vozEco;
    hablando = true;
    try { onHablando(true); } catch { /* nada */ }
    try {
      const { url } = await pedirAudioEnCola(texto, vozBloque);
      const sig = bloques[i + 1];
      if (sig) pedirAudioEnCola(sig.frases.join(' '), vozEco).catch(() => {});
      if (token !== cadenaVoz) return;
      await reproducirConColchon(url, rate);
      if (token !== cadenaVoz) return;
      setTimeout(() => hablarBloquesEcos(bloques, i + 1, token, tono), b.pausaMs);
    } catch (e) {
      const motivo = String(e && e.message ? e.message : e);
      motivoTTS = motivo;
      if (/429|limite/.test(motivo) && reintento < 1) {
        motorUsado = 'mp3';
        setTimeout(() => hablarBloquesEcos(bloques, i, token, tono, reintento + 1), 3000 * (reintento + 1));
        return;
      }
      fallosTTS++;
      if (fallosTTS >= 3) ttsReal = false;
      motorUsado = 'navegador';
      hablarBloques(bloques, i, token);
    }
  }

  function hablarBloques(bloques, i, token, sinEco, alTerminar = null) {
    if (token !== cadenaVoz) return;
    if (i >= bloques.length) {
      hablando = false;
      tFinVoz = performance.now();
      try { onHablando(false); } catch { /* nada */ }
      reiniciarPausa();
      return;
    }
    const b = bloques[i];
    const esCita = b.voz === 'cita';
    const vCita = esCita ? vozCita() : null;
    const voz = vCita || vozEspanola();
    const ajustePitch = esCita && !vCita ? PITCH_CITA_SIN_VOZ : 1;
    let piezas;
    const MODO = modeTts();
    if (MODO === 'frase' || MODO === 'frase-lead' || MODO === 'eco') piezas = b.frases.slice();
    else piezas = [b.frases.join(' ')];
    if (MODO === 'frase-lead') piezas = piezas.map((f) => '… ' + f);
    if (MODO === 'eco' && !sinEco) piezas = piezas.map((f) => ecoPrimera(f));
    if (MODO === 'bloque-lead' && piezas[0]) piezas[0] = '… ' + piezas[0];
    nLocuciones += piezas.length;
    const ultima = piezas.length - 1;
    piezas.forEach((f, k) => {
      const pr = prosodiaFrase(b, (k > 0 && MODO !== 'frase') ? 1 : k);
      const u = new Utterance(f);
      u.lang = (voz && voz.lang) || 'es-ES';
      u.rate = pr.rate;
      u.pitch = Math.max(0.1, Math.min(2, pr.pitch * ajustePitch));
      u.volume = 1;
      if (voz) u.voice = voz;
      if (k === ultima) {
        u.onend = () => {
          if (token !== cadenaVoz) return;
          colaPendiente = { bloques, i: i + 1, token, sinEco, alTerminar };
          setTimeout(() => {
            if (token !== cadenaVoz) return;
            if (pausada) return;
            colaPendiente = null;
            hablarBloques(bloques, i + 1, token, sinEco, alTerminar);
          }, b.pausaMs);
        };
      }
      // aviso por PIEZA terminada (opción alTerminar): lo usa /live para saber cuántas
      // frases se han oído DE VERDAD y no dar por oída la que se corta a medias
      if (alTerminar) {
        const previo = u.onend;
        u.onend = (ev) => {
          if (previo) previo(ev);
          try { alTerminar(f); } catch { /* nada */ }
        };
      }
      // corte al acabar la palabra: `boundary` salta al EMPEZAR cada palabra
      u.onboundary = (ev) => {
        if (!cortarPalabra) return;
        if (ev && ev.name && ev.name !== 'word') return;
        terminarCortePalabra();
      };
      speech.speak(u);
    });
  }

  function calentarVozNavegador() {
    if (motorCaliente || !speech || !Utterance || motorVoz === 'silencio') return;   // en silencio no se calienta (ni un susurro)
    motorCaliente = true;
    try {
      const u = new Utterance('Preparando la voz.');
      u.lang = 'es-ES'; u.volume = 0.001; u.rate = 1;
      speech.speak(u);
    } catch { /* nada */ }
  }

  /* ¿Puede sonar ya? Un susurro inaudible: si no arranca en 700 ms, falta gesto. */
  function probarAudio() {
    if (vozDesbloqueada) return Promise.resolve(true);
    if (!speech || !Utterance) return Promise.resolve(false);
    return new Promise((res) => {
      let arranco = false;
      try {
        const u = new Utterance('.');
        u.volume = 0; u.rate = 2;
        u.onstart = () => { arranco = true; vozDesbloqueada = true; try { speech.cancel(); } catch { /* nada */ } res(true); };
        u.onerror = () => res(false);
        speech.speak(u);
      } catch { return res(false); }
      setTimeout(() => { if (!arranco) { try { speech.cancel(); } catch { /* nada */ } res(false); } }, 700);
    });
  }
  async function avisarSiMudo() {
    if (avisoVozVisto || vozDesbloqueada || motorVoz === 'silencio') return;
    const ok = await probarAudio();
    if (ok) return;
    avisoVozVisto = true;
    try { onAvisoVoz(true); } catch { /* nada */ }
  }
  function activarVoz(silencioso) {
    try {
      const u = new Utterance(silencioso ? '.' : 'Voz activada.');
      u.volume = 0.001; u.rate = silencioso ? 2 : 1;
      u.onstart = () => { vozDesbloqueada = true; };
      speech.speak(u);
    } catch { /* nada */ }
    vozDesbloqueada = true;
    try { onAvisoVoz(false); } catch { /* nada */ }
  }

  /* PASOS: mientras el nodo o el modelo piensan se dice algo coherente con la fase.
   * La marca [PASO:X] la pone el motor al principio del prompt.                  */
  function decirPaso(clave, forzar) {
    if (motorVoz === 'silencio') return;
    if (pasosCallados) return;     // corte en curso: no se dice «…» aunque el core siga trabajando
    if (!forzar && pasoDicho === clave) return;
    pasoDicho = clave;
    const frase = FRASES.siguiente(clave, pregunta() || dicho() || '');
    if (!frase) return;
    try { hablarNavegador(frase, 'neutral', { sinMuletilla: true, encolar: false, refuerzo: true }); } catch { /* nada */ }
    meta(frase);
  }

  const relleno = () => RELLENOS[turnoRelleno++ % RELLENOS.length];
  function setCultura(c) {
    cultura = String(c || 'es');
    almacen.escribirTexto('lw_cultura', cultura);
    if (FRASES.setCultura) FRASES.setCultura(cultura);
  }
  const rearmarTts = () => { ttsReal = true; fallosTTS = 0; motivoTTS = ''; };
  const limpiarCacheTts = () => { cacheTTS.clear(); };
  const reiniciarPaso = () => { pasoDicho = ''; };
  /* Corta las frases de espera (decirPaso) sin tocar el resto de la voz: lo llama el live
   * al cortar (botón «Parar voz» / barge-in) y las rearma al empezar un turno.          */
  const callarPasos = (v) => { pasosCallados = !!v; };
  /* Para el banco del anti-eco: simula que «acabo de decir» `texto`. */
  const simularDicho = (texto) => { lineaDicha = String(texto || ''); tFinVoz = performance.now(); };
  /* Nuevo turno: la linea contra la que se compara el eco es solo la de ESTE turno */
  const reiniciarDicho = () => { lineaDicha = ''; tFinVoz = 0; };
  const primerGesto = () => { armarSesionVoz(); if (!vozDesbloqueada) activarVoz(true); try { onAvisoVoz(false); } catch { /* nada */ } };

  return {
    /* estado y control */
    get motor() { return motorVoz; },
    set motor(v) { motorVoz = String(v || 'navegador'); },
    get estado() {
      return { motor: motorVoz, motorUsado, ttsReal, motivoTTS, fallosTTS, hablando, pausada, nLocuciones,
        vozEco, vozNav, vozUsada, modoTts: modeTts(), rate: RATE_ECOS, colchonMs: COLCHON_MS, lineaDicha };
    },
    get vozNav() { return vozNav; },
    set vozNav(v) { vozNav = String(v || ''); almacen.escribirTexto('lw_voz_nav', vozNav); },
    get desbloqueada() { return vozDesbloqueada; },
    set vozEco(v) { vozEco = String(v || 'nestor'); almacen.escribirTexto('lw_voz_eco', vozEco); },
    get vozEco() { return vozEco; },
    get cultura() { return cultura; },
    setCultura,
    get nLocuciones() { return nLocuciones; },
    set nLocuciones(n) { nLocuciones = Number(n) || 0; },
    get modoTts() { return modeTts(); },
    set modoTts(v) { modeTtsCache = MODOS_TTS.includes(v) ? v : 'frase'; almacen.escribirTexto('lw_tts', modeTtsCache); },

    /* hablar / parar / pausar */
    hablar, hablarNavegador, hablarReal, audioDe, pararLaVoz, pararAlAcabarPalabra, pausarLaVoz, pararAudio,
    calentarVozNavegador, decirPaso, relleno, probarAudio, avisarSiMudo, activarVoz,
    partir, partirEco, ecoPrimera, trocearBloques, vozEspanola, vozCita, vocesEspanolas, reiniciarDicho,
    rearmarTts, limpiarCacheTts, reiniciarPaso, callarPasos, simularDicho, primerGesto, setCultura,
    armarSesionVoz, esIOS,
    TONOS, RELLENOS, MULETILLAS,
  };
}
