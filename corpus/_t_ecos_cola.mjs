// Banco de la COLA mp3 (voz.js motor 'ecos'): dos hablar(encolar:true) seguidos NO deben
// sonar a la vez (antes cada llamada abría cadena nueva → dos voces). Se cuenta cuántas
// AudioBufferSource se crean mientras suena la primera (cada locución crea 2: colchón + fuente).
import puppeteer from 'puppeteer-core';
const BASE = process.env.VOZ_URL || 'http://127.0.0.1:8148';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));
await page.goto(BASE + '/demo/voz/live/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });

const r = await page.evaluate(async () => {
  const voz = window.__live.nucleo.voz;
  // TTS falso: el endpoint devuelve el WAV es1 como audio_data (decodeAudioData acepta wav)
  const wav = new Uint8Array(await (await fetch('/demo/voz/asr/_es1.wav')).arrayBuffer());
  let bin = '';
  for (let i = 0; i < wav.length; i += 0x8000) bin += String.fromCharCode.apply(null, wav.subarray(i, i + 0x8000));
  const b64 = btoa(bin);
  const fOrig = window.fetch;
  window.fetch = (u, o) => (String(u).includes('cadences.app/api/tts')
    ? Promise.resolve(new Response(JSON.stringify({ audio_data: b64, duration_seconds: 4, provider: 'test' }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    : fOrig(u, o));
  const AC = window.AudioContext || window.webkitAudioContext;
  const orig = AC.prototype.createBufferSource;
  window.__srcs = 0;
  AC.prototype.createBufferSource = function patched() { window.__srcs++; return orig.call(this); };
  voz.motor = 'ecos';
  voz.hablar('Uno dos tres.', 'neutral', { encolar: true, sinMuletilla: true });
  await new Promise((r2) => setTimeout(r2, 350));
  const srcsTras1 = window.__srcs;
  voz.hablar('Cuatro cinco seis.', 'neutral', { encolar: true, sinMuletilla: true });
  await new Promise((r2) => setTimeout(r2, 350));
  return { srcsTras1, srcs: window.__srcs, hablando: voz.estado.hablando, usado: voz.estado.motorUsado };
});
console.log('  ' + JSON.stringify(r));
prueba('la 1ª locución suena (2 fuentes: colchón + audio)', r.srcsTras1 === 2, JSON.stringify(r));
prueba('el hablar(encolar) mientras suena NO abre otra reproducción (sigue en 2)', r.srcs === 2, JSON.stringify(r));
prueba('sin pageerrors', errores.length === 0, errores.join(' | '));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
