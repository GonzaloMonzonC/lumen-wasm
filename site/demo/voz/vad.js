/* VAD ligero para el barge-in de /demo/voz/live.
 *
 * Un canal SOLO de microfono (getUserMedia con cancelacion de eco) manda: no depende
 * de SpeechRecognition (que a veces cae) ni de su transcripcion. Decide si el sonido
 * es VOZ HUMANA mirando tres cosas de la senal:
 *   - energia (RMS en dB) por encima del ruido de fondo (piso adaptativo);
 *   - caracter armonico: pico de autocorrelacion en el rango de pitch (80-400 Hz).
 *     Una tos o un golpe es ruido ancho, corto y sin periodo -> NO interrumpe;
 *   - duracion: voz sostenida (>= ~240 ms) frente a un golpe corto.
 *
 * Sin modelos ni descargas (Silero en zaelar son ~15 MB de assets): la misma clase de
 * senal en version minima. Las funciones puras (analizar / crearDetector) se pueden
 * medir en Node sin microfono; lo de abajo es el pegamento del navegador. */

const MIN_MS_VOZ = 240;

/* Analiza una ventana de muestras (time-domain): { db, zcr, armonico }. */
export function analizar(muestras, sr) {
  // decima x2 (autocorrelacion mas barata): a 48 kHz quedan 24 kHz, sobra para pitch
  const paso = 2;
  const n = Math.floor(muestras.length / paso);
  if (n < 16) return { db: -120, zcr: 0, armonico: 0 };
  const x = new Float32Array(n);
  let suma = 0, cruces = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const v = muestras[i * paso];
    x[i] = v;
    suma += v * v;
    if (i > 0 && ((v < 0) !== (prev < 0))) cruces++;
    prev = v;
  }
  const rms = Math.sqrt(suma / n) || 1e-9;
  const db = 20 * Math.log10(rms);
  const zcr = cruces / (n - 1);          // sube con ruido tipo tos / fricativa
  const sr2 = sr / paso;
  // autocorrelacion normalizada: maximo en lags del pitch humano (80-400 Hz)
  const lagMin = Math.max(2, Math.floor(sr2 / 400));
  const lagMax = Math.min(Math.floor(sr2 / 80), Math.floor(n / 2));
  let armonico = 0;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let c = 0, e = 0;
    const m = n - lag;
    for (let i = 0; i < m; i++) { c += x[i] * x[i + lag]; e += x[i] * x[i]; }
    const r = c / (e || 1e-9);
    if (r > armonico) armonico = r;
  }
  return { db, zcr, armonico };
}

/* Maquina de estados: push(analisis, ms) -> true cuando acaba de detectar VOZ HUMANA.
 * Dos ideas copiadas de silero-vad (MIT, utils_vad.get_speech_timestamps):
 *  - HISTERESIS: entra con `umbralDb` y se mantiene con `umbralDb - histeresisDb`
 *    (silero: neg_threshold = threshold - 0.15) — un bajoncito dentro de la voz no
 *    parte la racha ni vuelve a disparar;
 *  - SILENCIO MINIMO (`silencioMs`, silero 100 ms): hace falta un hueco real para
 *    rearmar — un hueco de 50 ms entre silabas no cuenta como fin de voz.        */
export function crearDetector({ umbralDb = 12, msVoz = MIN_MS_VOZ, armonicoMin = 0.45, fraccionArmonica = 0.5,
                                histeresisDb = 5, silencioMs = 120 } = {}) {
  let piso = null;      // ruido de fondo (dB), se aprende solo
  let racha = 0;        // ms seguidos con energia alta
  let frames = 0;       // frames de la racha
  let armon = 0;        // frames de la racha con caracter armonico (voz)
  let disparado = false;
  let bajo = 0;         // ms seguidos por debajo (para rearmar)
  let total = 0;

  function push(a, ms = 50) {
    if (piso === null) piso = a.db;
    total++;
    // los primeros 20 frames: el piso es el MINIMO visto (si arrancamos con ruido!)
    if (total <= 20 && a.db < piso) piso = a.db;
    const entra = a.db > piso + umbralDb;
    const sigue = racha > 0 && a.db > piso + umbralDb - histeresisDb;   // histeresis dentro de la racha
    if (!entra && !sigue) {
      bajo += ms;
      if (bajo >= silencioMs) {               // silencio de verdad: se rearma
        racha = 0; frames = 0; armon = 0; disparado = false;
        piso = piso * 0.97 + a.db * 0.03;
      }
      return false;
    }
    bajo = 0;
    racha += ms; frames++;
    if (a.armonico >= armonicoMin) armon++;
    if (!disparado && racha >= msVoz && armon >= Math.max(1, Math.ceil(frames * fraccionArmonica))) {
      disparado = true;
      return true;                            // VOZ HUMANA: dispara una vez por racha
    }
    return false;
  }

  return {
    push,
    get piso() { return piso; },
    estado: () => ({ piso, racha, frames, armonico: armon, disparado, bajo }),
  };
}

/* Canal de microfono (solo para el VAD): getUserMedia con cancelacion de eco para que
 * la voz del propio altavoz no entre en la senal. Devuelve { parar, detector, nivel }. */
export async function crearVadMicro(opciones = {}) {
  const { onVoz = () => {}, msTick = 50, ...resto } = opciones;
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    throw new Error('este navegador no da acceso al microfono');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) throw new Error('sin Web Audio');
  const ctx = new Ctx();
  if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* nada */ } }
  const fuente = ctx.createMediaStreamSource(stream);
  const analizador = ctx.createAnalyser();
  analizador.fftSize = 2048;
  analizador.smoothingTimeConstant = 0;
  fuente.connect(analizador);
  const buf = new Float32Array(analizador.fftSize);
  const detector = crearDetector(resto);
  let parado = false, ultimo = 0, ultimoNivel = null;
  const timer = setInterval(() => {
    if (parado) return;
    try {
      analizador.getFloatTimeDomainData(buf);
      const ahora = performance.now();
      const ms = ultimo ? Math.min(ahora - ultimo, 200) : msTick;
      ultimo = ahora;
      const a = analizar(buf, ctx.sampleRate);
      ultimoNivel = a;
      if (detector.push(a, ms)) { try { onVoz(a); } catch { /* nada */ } }
    } catch { /* un frame malo no mata el VAD */ }
  }, msTick);
  function parar() {
    if (parado) return;
    parado = true;
    clearInterval(timer);
    try { stream.getTracks().forEach((t) => t.stop()); } catch { /* nada */ }
    try { ctx.close(); } catch { /* nada */ }
  }
  return { parar, detector, nivel: () => ultimoNivel };
}
