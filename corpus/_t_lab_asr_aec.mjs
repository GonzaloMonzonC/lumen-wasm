// Humo headless de la PRUEBA AEC del lab (micro falso + speechSynthesis falso que acaba).
import puppeteer from 'puppeteer-core';
const BASE = process.env.LAB_URL || 'http://127.0.0.1:8149';
const nav = await puppeteer.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: 'new',
  args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
});
const ctx = await nav.createBrowserContext();
await ctx.overridePermissions(BASE, ['microphone']);
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => { errores.push(String(e.message || e).slice(0, 200)); console.log('PAGEERROR:', String(e.message || e).slice(0, 200)); });
await page.evaluateOnNewDocument(() => {
  // speechSynthesis falso: speak() dispara onend a los 300 ms (headless puede no tener voces)
  const falso = {
    speaking: false, paused: false, getVoices: () => [{ name: 'fake-es', lang: 'es-ES' }],
    cancel: () => {}, pause: () => {}, resume: () => {},
    speak: (u) => { setTimeout(() => { try { u.onstart && u.onstart(); } catch { /* nada */ } }, 20); setTimeout(() => { try { u.onend && u.onend(); } catch { /* nada */ } }, 300); },
  };
  try { Object.defineProperty(window, 'speechSynthesis', { value: falso, configurable: true }); } catch { /* nada */ }
  window.SpeechSynthesisUtterance = window.SpeechSynthesisUtterance || function (t) { this.text = t; };
});
await page.goto(BASE + '/demo/voz/lab/asr/index.html', { waitUntil: 'domcontentloaded' });
await page.click('#cargar');
await page.waitForFunction(() => window.__lab && window.__lab.listo(), { timeout: 180000 });
console.log('modelo listo');
await page.click('#eco');
await page.waitForFunction(() => window.__lab.pruebaEco(), { timeout: 60000 });
const r = await page.evaluate(() => window.__lab.pruebaEco());
console.log('prueba AEC →', JSON.stringify(r));
await page.click('#ecoWav');
await page.waitForFunction(() => window.__lab.pruebaEco() && window.__lab.pruebaEco().tipo === 'wav', { timeout: 60000 });
const r2 = await page.evaluate(() => window.__lab.pruebaEco());
console.log('prueba AEC (WAV WebAudio) →', JSON.stringify(r2));
console.log('errores pagina:', errores.length);
await nav.close();
process.exit(errores.length ? 1 : 0);
