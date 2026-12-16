/* Prototipo medido: STT local en wasm (sherpa-onnx) con micro del dispositivo por
 * getUserMedia({echoCancellation:true}) — la vía para tener el AEC del dispositivo
 * actuando sobre lo que el reconocedor oye (webkitSpeechRecognition no acepta stream).
 *
 * Mide: peso/TIEMPO de carga (wasm+data), latencia a la primera parcial, cadencia de
 * parciales, final, y — con la prueba de fichero — la precisión del modelo es.        */
import { SpeechASR } from './speech-asr.esm.js';

const $ = (id) => document.getElementById(id);
const log = (m) => { const l = $('log'); l.textContent += m + '\n'; l.scrollTop = l.scrollHeight; };

/* A/B de restricciones del micro: el SDK llama a getUserMedia con todo a true; aquí se
 * reescriben según las casillas y se registran los settings REALES del track — si Chrome
 * no aplica echoCancellation (o el micro no lo sostiene), se ve aquí. */
(function envolverMicro() {
  const md = navigator.mediaDevices;
  if (!md || !md.getUserMedia) return;
  const real = md.getUserMedia.bind(md);
  md.getUserMedia = (c) => {
    const a = Object.assign({}, (c && c.audio) || {});
    a.echoCancellation = $('cAec') ? $('cAec').checked : true;
    a.noiseSuppression = $('cNs') ? $('cNs').checked : true;
    a.autoGainControl = $('cAgc') ? $('cAgc').checked : true;
    return real({ ...c, audio: a }).then((s) => {
      try {
        const t = s.getAudioTracks()[0];
        const st = t.getSettings ? t.getSettings() : {};
        const cap = t.getCapabilities ? t.getCapabilities() : {};
        const info = {
          pedido: { ec: a.echoCancellation, ns: a.noiseSuppression, agc: a.autoGainControl },
          activo: { ec: !!st.echoCancellation, ns: !!st.noiseSuppression, agc: !!st.autoGainControl },
          sostiene: { ec: cap.echoCancellation, ns: cap.noiseSuppression, agc: cap.autoGainControl },
          micro: t.label || '', rate: st.sampleRate || null,
        };
        window.__microInfo = info;
        if ($('microInfo')) {
          $('microInfo').textContent = 'pedido EC=' + info.pedido.ec + ' NS=' + info.pedido.ns + ' AGC=' + info.pedido.agc
            + ' · activo EC=' + info.activo.ec + ' NS=' + info.activo.ns + ' AGC=' + info.activo.agc
            + ' · soporta EC=' + info.sostiene.ec + ' · micro: ' + info.micro + ' · ' + info.rate + ' Hz';
        }
        log('micro: activo=' + JSON.stringify(info.activo) + ' sostiene=' + JSON.stringify(info.sostiene) + ' «' + info.micro + '»');
      } catch (e) { log('settings fallo ' + (e && e.message || e)); }
      return s;
    });
  };
})();
const marcas = {};
let asr = null;
let tMic0 = 0;
let primeraParcial = 0;
let ultimoParcial = 0;
let midiendoEco = false;
let ecoTexto = '';

function pintarMetricas() {
  const res = performance.getEntriesByType('resource')
    .filter((r) => r.name.includes('/asr/'))
    .map((r) => `${r.name.split('/').pop().split('?')[0]} ${Math.round(r.duration)} ms · ${Math.round((r.decodedBodySize || r.transferSize || 0) / 1024)} KB`);
  const lineas = [];
  if (marcas.listo) lineas.push('carga (init): ' + Math.round(marcas.listo - marcas.init0) + ' ms');
  if (primeraParcial && tMic0) lineas.push('primera parcial: +' + Math.round(primeraParcial - tMic0) + ' ms desde mic');
  if (primeraParcial && ultimoParcial) lineas.push('última parcial: +' + Math.round(ultimoParcial - tMic0) + ' ms');
  lineas.push(...res);
  $('metricas').textContent = lineas.join(' · ');
}

async function cargar() {
  $('cargar').disabled = true;
  $('estado').textContent = 'cargando modelo…';
  marcas.init0 = performance.now();
  asr = new SpeechASR({
    vadMode: 'off',                      // sin VAD: el endpoint lo ponemos nosotros
    twoPass: { enabled: false },
    punctuation: { enabled: false },
    sampleRate: 16000,
    modelPaths: { m_path: './asr' },
    onReady: () => {
      marcas.listo = performance.now();
      $('estado').textContent = 'modelo listo';
      $('mic').disabled = false;
      $('eco').disabled = false;
      $('ecoWav').disabled = false;
      log('listo en ' + Math.round(marcas.listo - marcas.init0) + ' ms');
      pintarMetricas();
    },
    onPartial: (texto) => {
      const ahora = performance.now();
      if (!primeraParcial) primeraParcial = ahora;
      if (texto === ultimoParcial) return;
      ultimoParcial = texto;
      if (midiendoEco) ecoTexto = texto;
      $('parcial').textContent = texto;
      log('parcial +' + Math.round(ahora - tMic0) + ' ms: ' + texto);
      pintarMetricas();
    },
    onResult: (texto) => {
      const ahora = performance.now();
      if (midiendoEco) ecoTexto += ' ' + texto;
      $('final').textContent = texto;
      log('FINAL +' + Math.round(ahora - tMic0) + ' ms: ' + texto);
    },
    onError: (...a) => { log('ERROR ' + a.map((x) => (x && x.message) || String(x)).join(' · ')); },
  });
  try {
    await asr.init();
  } catch (e) {
    $('estado').textContent = 'error al cargar: ' + (e && e.message || e);
    log('init fallo: ' + (e && e.message || e));
  }
}

async function mic() {
  if (!asr || !asr.isReady) return;
  if (asr.isRecording) {
    asr.stop();
    $('mic').textContent = '🎤 Micro';
    $('estado').textContent = 'parado';
    return;
  }
  primeraParcial = 0; ultimoParcial = 0;
  tMic0 = performance.now();
  $('estado').textContent = 'escuchando (AEC on)';
  $('mic').textContent = '⏹ Parar';
  try {
    await asr.start();
    log('mic abierto con echoCancellation/noiseSuppression/autoGainControl');
  } catch (e) {
    $('estado').textContent = 'error micro: ' + (e && e.message || e);
    log('mic fallo: ' + (e && e.message || e));
    $('mic').textContent = '🎤 Micro';
  }
}

async function conFichero(ev) {
  const f = ev.target.files && ev.target.files[0];
  if (!f || !asr || !asr.isReady) return;
  const t0 = performance.now();
  try {
    const texto = await asr.transcribeFile(f);
    const ms = Math.round(performance.now() - t0);
    $('final').textContent = texto;
    log(`fichero ${f.name} (${Math.round(f.size / 1024)} KB) → ${ms} ms → «${texto}»`);
  } catch (e) {
    log('transcribeFile fallo: ' + (e && e.message || e));
  }
}

/* Banco: simula streaming a ritmo real (bloques de 256 ms = 4096 muestras a 16 kHz) por el
 * mismo _processAudio del SDK y devuelve cuándo apareció la primera parcial. */
async function simularStream(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
  const audio = await ctx.decodeAudioData(buf);
  const pcm = audio.getChannelData(0);
  primeraParcial = 0; ultimoParcial = 0; tMic0 = performance.now();
  $('parcial').textContent = '';
  const tam = 4096;
  for (let i = 0; i < pcm.length; i += tam) {
    asr._processAudio(pcm.slice(i, i + tam));
    await new Promise((r) => setTimeout(r, 256));
  }
  await new Promise((r) => setTimeout(r, 300));
  return {
    primeraParcialMs: primeraParcial ? Math.round(primeraParcial - tMic0) : null,
    ultimaParcialMs: ultimoParcial ? Math.round(ultimoParcial - tMic0) : null,
    parcial: $('parcial').textContent,
  };
}

/* ── PRUEBA DE AEC ────────────────────────────────────────────────────────────────
 * Con el micro ABIERTO (getUserMedia con echoCancellation) se hace hablar al altavoz con
 * speechSynthesis una frase conocida. Si el AEC del dispositivo hace su trabajo, el ASR
 * NO debe transcribir esa frase (o casi nada): se cuentan cuántas palabras clave de lo
 * dicho aparecen en lo oído durante la prueba. Sin AEC saldría la frase entera.          */
const FRASE_ECO = 'El altavoz dice esta frase con el microfono abierto para ver si el eco se cancela';
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let pruebaEco = null;

async function probarAec() {
  if (!asr || !asr.isReady) return null;
  if (!asr.isRecording) await mic();
  if (!asr.isRecording) { $('ecoRes').textContent = 'sin micro'; return null; }
  $('ecoRes').textContent = 'hablando por el altavoz…';
  ecoTexto = ''; midiendoEco = true;
  $('parcial').textContent = '';
  const u = new SpeechSynthesisUtterance(FRASE_ECO);
  u.lang = 'es-ES';
  try {
    const vs = (speechSynthesis.getVoices() || []).filter((v) => /^es/i.test(v.lang));
    if (vs.length) u.voice = vs[0]; else { const v2 = ((speechSynthesis.getVoices() || []).find((v) => /es/i.test(v.lang))); if (v2) u.voice = v2; }
  } catch { /* nada */ }
  await new Promise((r) => {
    let fin = false;
    const acabar = () => { if (!fin) { fin = true; setTimeout(r, 1200); } };   // cola del eco en el ASR
    u.onend = acabar; u.onerror = acabar;
    try { speechSynthesis.cancel(); speechSynthesis.speak(u); } catch { acabar(); }
    setTimeout(acabar, 12000);                                                // red si onend no llega
  });
  midiendoEco = false;
  const oido = ecoTexto.trim();
  const pal = norm(oido).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const clave = norm(FRASE_ECO).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const comunes = pal.filter((w) => clave.includes(w));
  const veredicto = !oido
    ? 'sin eco: el ASR no ha transcrito nada del altavoz (AEC OK)'
    : (comunes.length === 0
      ? 'AEC OK: ha oído algo pero sin palabras de la frase («' + oido + '»)'
      : 'ECO DETECTADO (' + comunes.length + ' palabras de la frase): ' + comunes.join(', ') + ' — oído: «' + oido + '»');
  pruebaEco = { oido, comunes, veredicto };
  $('ecoRes').textContent = veredicto;
  log('prueba AEC → ' + veredicto);
  return pruebaEco;
}

/* Variante: reproduce el WAV por WebAudio (no speechSynthesis). Si Chrome solo cancela el
 * eco del audio que pasa por su pipeline de WebAudio, aquí el veredicto será «sin eco». */
const FRASE_WAV = 'que es el digest recalculable de lumen. el diseno de reconvergencia tiene cinco piezas. zalo y la p d b se sincronizan por d d p.';
async function probarAecWav() {
  if (!asr || !asr.isReady) return null;
  if (!asr.isRecording) await mic();
  if (!asr.isRecording) { $('ecoRes').textContent = 'sin micro'; return null; }
  $('ecoRes').textContent = 'reproduciendo WAV por WebAudio…';
  ecoTexto = ''; midiendoEco = true;
  $('parcial').textContent = '';
  try {
    const buf = await (await fetch('./_es1.wav')).arrayBuffer();
    const ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    const audio = await ctx.decodeAudioData(buf);
    const src = ctx.createBufferSource();
    src.buffer = audio; src.connect(ctx.destination);
    await new Promise((r) => {
      let fin = false;
      const acabar = () => { if (!fin) { fin = true; setTimeout(r, 1500); } };
      src.onended = acabar;
      src.start();
      setTimeout(acabar, 15000);
    });
    try { await ctx.close(); } catch { /* nada */ }
  } catch (e) { log('probarAecWav fallo: ' + (e && e.message || e)); }
  midiendoEco = false;
  const oido = ecoTexto.trim();
  const pal = norm(oido).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const clave = norm(FRASE_WAV).split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
  const comunes = pal.filter((w) => clave.includes(w));
  const veredicto = !oido
    ? 'WAV por WebAudio: sin eco (AEC OK)'
    : (comunes.length === 0
      ? 'WAV por WebAudio: AEC OK (oyó algo sin palabras del WAV: «' + oido + '»)'
      : 'WAV por WebAudio: ECO DETECTADO (' + comunes.length + ' palabras): ' + comunes.join(', ') + ' — oído: «' + oido + '»');
  pruebaEco = { oido, comunes, veredicto, tipo: 'wav' };
  $('ecoRes').textContent = veredicto;
  log('prueba AEC (WAV WebAudio) → ' + veredicto);
  return pruebaEco;
}

$('cargar').onclick = cargar;
$('mic').onclick = mic;
$('eco').onclick = probarAec;
$('ecoWav').onclick = probarAecWav;
$('wav').onchange = conFichero;
// cambiar una casilla de restricciones con el micro abierto: se para el micro (los settings
// de un stream no se pueden cambiar en caliente) — la siguiente pulsación lo reabre con ellas
for (const id of ['cAec', 'cNs', 'cAgc']) {
  const el = $(id);
  if (el) el.onchange = () => {
    if (asr && asr.isRecording) {
      asr.stop();
      $('mic').textContent = '🎤 Micro';
      $('estado').textContent = 'parado (casillas cambiadas)';
      log('micro parado: ' + id + '=' + el.checked + ' → pulsa «Probar AEC» o 🎤 Micro para reabrir con las casillas');
    }
  };
}

/* Expuesto para el banco headless */
window.__lab = {
  listo: () => !!(asr && asr.isReady),
  grabando: () => !!(asr && asr.isRecording),
  transcribirTexto: async (f) => (asr ? asr.transcribeFile(f) : null),
  simularStream,
  probarAec,
  probarAecWav,
  pruebaEco: () => pruebaEco,
  micro: () => window.__microInfo || null,
  metricas: () => ({
    cargaMs: marcas.listo ? Math.round(marcas.listo - marcas.init0) : null,
    primeraParcialMs: primeraParcial ? Math.round(primeraParcial - tMic0) : null,
    ultimaParcialMs: ultimoParcial ? Math.round(ultimoParcial - tMic0) : null,
    parcial: $('parcial').textContent,
    final: $('final').textContent,
    log: $('log').textContent,
  }),
};
