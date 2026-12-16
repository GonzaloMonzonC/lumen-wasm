// Lab ASR headless: carga el modelo (sherpa-onnx wasm es) y transcribe un WAV real.
//   python3 -m http.server 8149 --bind 127.0.0.1   (desde la raíz de lumen-wasm)
//   node corpus/_tmp_lab_asr.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.LAB_URL || 'http://127.0.0.1:8149';
const nav = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
});
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => { errores.push(String(e.message || e).slice(0, 200)); console.log('PAGEERROR:', String(e.message || e).slice(0, 200)); });
page.on('console', (m) => { const t = m.text(); if (/error|fallo|ERROR/i.test(t) && !/WASM\]/.test(t)) console.log('CONSOLE:', t.slice(0, 200)); });

await page.goto(BASE + '/demo/voz/lab/asr/index.html', { waitUntil: 'domcontentloaded' });
await page.click('#cargar');
try {
  await page.waitForFunction(() => window.__lab && window.__lab.listo(), { timeout: 180000 });
  console.log('modelo LISTO');
} catch {
  console.log('TIMEOUT esperando listo. log:', (await page.evaluate(() => (window.__lab ? window.__lab.metricas().log : '(sin __lab)'))).slice(-800));
  await nav.close();
  process.exit(1);
}
const m = await page.evaluate(() => window.__lab.metricas());
console.log('metricas:', JSON.stringify({ cargaMs: m.cargaMs, parcial: m.parcial, final: m.final }));

// transcripción del WAV (decodifica + resample + reconocedor offline online-stream)
const texto = await page.evaluate(async () => {
  const buf = await (await fetch('./_es1.wav')).arrayBuffer();
  const file = new File([buf], '_es1.wav', { type: 'audio/wav' });
  return await window.__lab.transcribirTexto(file);
});
console.log('transcripcion:', JSON.stringify(texto));

// streaming a ritmo real: cuándo sale la primera parcial (latencia de streaming)
const st = await page.evaluate(() => window.__lab.simularStream('./_es1.wav'));
console.log('streaming:', JSON.stringify(st));
console.log('errores pagina:', errores.length);
await nav.close();
