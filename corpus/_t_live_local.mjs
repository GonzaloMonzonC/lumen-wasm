// Banco e2e del dictado LOCAL (ReconLocal, ?stt=local): micro = WAV en bucle, sin red real.
//   (en site/) python3 -m http.server 8148 --bind 127.0.0.1
//   VOZ_URL=http://127.0.0.1:8148 node corpus/_t_live_local.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'http://127.0.0.1:8148';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));

await page.evaluateOnNewDocument(() => {
  // speechSynthesis falso: la voz 'suena' y acaba al instante
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null, getVoices: () => [],
    speak: (u) => {
      const t = String(u.text || '');
      (window.__vozLog = window.__vozLog || []).push(t);
      setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 10);
      setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 150);
    },
    cancel: () => {}, pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });

  // micro sintético: el WAV de prueba en bucle (mismo stream para todos los getUserMedia)
  let fuente = null;
  navigator.mediaDevices.getUserMedia = async () => {
    if (fuente) return fuente.dest.stream;
    const buf = await (await fetch('/demo/voz/asr/_es1.wav')).arrayBuffer();
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch { /* nada */ } }
    const audio = await ctx.decodeAudioData(buf);
    const dest = ctx.createMediaStreamDestination();
    const src = ctx.createBufferSource();
    src.buffer = audio; src.loop = true; src.connect(dest); src.start();
    fuente = { ctx, src, dest };
    window.__fuenteWav = fuente;
    return dest.stream;
  };
});

let nStream = 0;
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = req.url();
  const alWorker = u.includes('/v1/chat/completions') && u.includes('workers.dev');
  if (alWorker && req.method() === 'OPTIONS') {
    return req.respond({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-nodo,x-lumen-session', 'Access-Control-Allow-Methods': 'POST' } });
  }
  if (alWorker && req.method() === 'POST') {
    try { if (JSON.parse(req.postData() || '{}').stream === true) nStream++; } catch { /* nada */ }
    const cuerpo = 'data: {"choices":[{"delta":{"content":"Respuesta de prueba del banco."},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n';
    return req.respond({ status: 200, headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' }, body: cuerpo });
  }
  req.continue();
});

await page.goto(BASE + '/demo/voz/live/?e2e=1&stt=local', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
prueba('la página /live?stt=local carga con el corpus', true);

await page.click('#mic');
let arranco = false;
try {
  await page.waitForFunction(() => window.__live.estado().recon.inicios >= 1, { timeout: 120000 });
  arranco = true;
} catch { arranco = false; }
prueba('el dictado local arranca (carga modelo + getUserMedia + onstart)', arranco);
if (arranco) {
  try {
    await page.waitForFunction(
      () => /lumen|recalculable|daiestre|digest|piezas|reconvergencia/i.test(document.getElementById('dicho').value || ''),
      { timeout: 60000 });
  } catch { /* abajo falla el assert */ }
  const v = await page.evaluate(() => document.getElementById('dicho').value || '');
  prueba('el dictado local transcribe el WAV a la casilla', /lumen|recalculable|daiestre|digest|piezas|reconvergencia/i.test(v), JSON.stringify(v.slice(0, 140)));
  console.log('  dicho = ' + JSON.stringify(v.slice(0, 200)));
}
prueba('sin pageerrors', errores.length === 0, errores.join(' | '));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
