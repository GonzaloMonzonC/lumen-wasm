// Lab ASR: ruta de MICRÓFONO con el micro falso de Chrome (verifica start()/_processAudio).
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
await page.goto(BASE + '/demo/voz/lab/asr/index.html', { waitUntil: 'domcontentloaded' });
await page.click('#cargar');
await page.waitForFunction(() => window.__lab && window.__lab.listo(), { timeout: 180000 });
console.log('modelo listo');
await page.click('#mic');                    // inicia start()
await new Promise((r) => setTimeout(r, 4000));
const st = await page.evaluate(() => ({
  grabando: window.__lab.grabando(),
  estado: document.getElementById('estado').textContent,
  log: document.getElementById('log').textContent.slice(-500),
  parcial: document.getElementById('parcial').textContent,
}));
console.log(JSON.stringify(st, null, 1));
console.log('errores pagina:', errores.length);
await nav.close();
