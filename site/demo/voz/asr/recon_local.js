/* ReconLocal — dictado LOCAL en wasm (sherpa-onnx, zipformer-30M es de SURUS, int8) con el
 * micro por getUserMedia({echoCancellation:true,...}).
 *
 * Misma API que webkitSpeechRecognition para que el live lo use tal cual:
 *   const r = new ReconLocal(); r.lang=…; r.onstart/onresult/onerror/onend; r.start(); r.stop(); r.abort();
 * onresult recibe { resultIndex: 0, results: [ [{transcript}] ] } con results[0].isFinal.
 *
 * Por qué: medido 16-dic-2026 en el PC de Gonzalo (lab demo/voz/lab/asr):
 *   · con echoCancellation:true el webkitSpeechRecognition SEGUÍA oyendo al bot (el AEC de
 *     Chrome no toca su captura interna) → bucle de eco;
 *   · el micro de getUserMedia con AEC SÍ cancelaba el audio que suena por WebAudio
 *     (WAV por WebAudio → «sin eco»), no el de speechSynthesis.
 * De ahí: voz mp3 por WebAudio (?motor=ecos) + este dictado local (?stt=local).
 *
 * Carga sin .data: 36,9 MB no caben en Cloudflare Pages (25 MiB/fichero) → el encoder va en
 * 2 trozos (18 MB) y los onnx se escriben en el FS de emscripten (FS_createDataFile) antes
 * de crear el reconocedor. El loadPackage del js va vacío (tools/asr_assets.py lo genera).
 */

const BASE = new URL('./', import.meta.url).href;

let _rec = null;      // OnlineRecognizer de sherpa (uno, se reutiliza entre start/stop)
let _cargaP = null;   // promesa de carga (idempotente)

function cargarScript(src) {
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => res();
    s.onerror = () => rej(new Error('no carga ' + src));
    document.head.appendChild(s);
  });
}

async function bytesDe(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + ' → HTTP ' + r.status);
  return new Uint8Array(await r.arrayBuffer());
}

async function cargarModelo() {
  // 1) runtime emscripten: window.Module con locateFile (mismo patrón que speech-asr)
  await new Promise((res, rej) => {
    if (window.Module && window.Module._malloc) return res();
    window.Module = {
      locateFile: (p) => BASE + p,
      print: () => {}, printErr: () => {},
      onAbort: (m) => rej(new Error('wasm abort: ' + m)),
      onRuntimeInitialized: () => res(),
    };
    cargarScript(BASE + 'sherpa-onnx-wasm-main-asr.js').catch(rej);
  });
  if (typeof window.createOnlineRecognizer !== 'function') await cargarScript(BASE + 'sherpa-onnx-asr.js');
  const M = window.Module;
  const escribir = (nombre, bytes) => {
    try { M.FS.unlink('/' + nombre); } catch { /* no existía */ }
    M.FS_createDataFile('/', nombre, bytes, true, true, true);
  };
  const t0 = performance.now();
  escribir('tokens.txt', new TextEncoder().encode(await (await fetch(BASE + 'model/tokens.txt')).text()));
  escribir('decoder.onnx', await bytesDe(BASE + 'model/decoder.onnx'));
  escribir('joiner.onnx', await bytesDe(BASE + 'model/joiner.onnx'));
  // encoder partido en 2 trozos (límite 25 MiB/fichero de Pages) → se concatena aquí
  const p0 = await bytesDe(BASE + 'model/encoder.0.bin');
  const p1 = await bytesDe(BASE + 'model/encoder.1.bin');
  const enc = new Uint8Array(p0.length + p1.length);
  enc.set(p0, 0); enc.set(p1, p0.length);
  escribir('encoder.onnx', enc);
  if (typeof window.createOnlineRecognizer !== 'function') throw new Error('sin createOnlineRecognizer');
  const rec = window.createOnlineRecognizer(M);
  console.log('[ReconLocal] modelo listo en ' + Math.round(performance.now() - t0) + ' ms (' + Math.round(enc.length / 1e6) + ' MB encoder)');
  return rec;
}

export class ReconLocal {
  constructor() {
    this.lang = 'es-ES';
    this.continuous = true;
    this.interimResults = true;
    this.maxAlternatives = 1;
    this.onstart = null;
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    this._activo = false;
    this._arrancando = false;
    this._cancelar = false;
    this._stream = null;
    this._proc = null;
    this._src = null;
    this._media = null;
    this._ctx = null;
    this._ultimo = '';
  }

  /** Carga el modelo una vez (idempotente). El live puede lanzarla en segundo plano. */
  static cargar() {
    if (!_cargaP) {
      _cargaP = cargarModelo()
        .then((r) => { _rec = r; return r; })
        .catch((e) => { _cargaP = null; throw e; });
    }
    return _cargaP;
  }
  static get listo() { return !!_rec; }

  async start() {
    if (this._activo || this._arrancando) return;
    this._arrancando = true;
    this._cancelar = false;
    try {
      const rec = await ReconLocal.cargar();
      if (this._cancelar) return;
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this._cancelar) { try { media.getTracks().forEach((t) => t.stop()); } catch { /* nada */ } return; }
      const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      const src = ctx.createMediaStreamSource(media);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      const stream = rec.createStream();
      this._ctx = ctx; this._src = src; this._proc = proc; this._media = media; this._stream = stream;
      this._ultimo = '';
      proc.onaudioprocess = (e) => { if (this._activo) this._audio(e.inputBuffer.getChannelData(0)); };
      src.connect(proc);
      proc.connect(ctx.destination);   // (salida en ceros; necesario para que corra el procesador)
      this._activo = true;
      try { this.onstart && this.onstart({}); } catch { /* nada */ }
    } catch (e) {
      try { this.onerror && this.onerror({ error: (e && e.name) || 'error' }); } catch { /* nada */ }
      this._soltar(false);
    } finally {
      this._arrancando = false;
    }
  }

  _audio(samples) {
    const rec = _rec, st = this._stream;
    if (!rec || !st) return;
    try {
      st.acceptWaveform(16000, samples);
      while (rec.isReady(st)) rec.decode(st);
      const texto = String((rec.getResult(st) || {}).text || '').trim();
      if (texto && texto !== this._ultimo) { this._ultimo = texto; this._emitir(texto, false); }
      if (rec.isEndpoint(st)) {
        if (texto) this._emitir(texto, true);
        rec.reset(st);
        this._ultimo = '';
      }
    } catch (e) {
      try { this.onerror && this.onerror({ error: 'local' }); } catch { /* nada */ }
      this._soltar(true);
    }
  }

  _emitir(texto, esFinal) {
    const res0 = [{ transcript: texto }];
    res0.isFinal = !!esFinal;
    try { this.onresult && this.onresult({ resultIndex: 0, results: [res0] }); } catch { /* nada */ }
  }

  stop() { this._cancelar = true; this._soltar(true); }
  abort() { this._cancelar = true; this._soltar(true); }

  _soltar(avisar) {
    const estaba = this._activo;
    this._activo = false;
    try { this._proc && this._proc.disconnect(); } catch { /* nada */ }
    try { this._src && this._src.disconnect(); } catch { /* nada */ }
    try { this._media && this._media.getTracks().forEach((t) => t.stop()); } catch { /* nada */ }
    try { this._ctx && this._ctx.close(); } catch { /* nada */ }
    try { if (this._stream && this._stream.free) this._stream.free(); } catch { /* nada */ }
    this._stream = null; this._proc = null; this._src = null; this._media = null; this._ctx = null;
    if (avisar && estaba) { try { this.onend && this.onend({}); } catch { /* nada */ } }
  }
}
