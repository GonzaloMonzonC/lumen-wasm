// Pregunta libre a la demo de voz EN PRODUCCION y pinta respuesta + via + citas.
//   node corpus/_tmp_pregunta.mjs "pregunta 1" "pregunta 2" ...
import puppeteer from 'puppeteer-core';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'https://lumen-wasm.cadences.app/demo/voz/';
const QS = process.argv.slice(2);
const nav = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await nav.newPage();
await page.goto(URL + '?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });

for (const q of QS) {
  await page.evaluate(() => { document.querySelector('#resp').textContent = ''; document.querySelector('#via').textContent = ''; });
  await page.$eval('#dicho', (el, v) => { el.value = v; }, q);
  const t0 = Date.now();
  await page.click('#va');
  await page.waitForFunction(() => {
    const r = document.querySelector('#resp');
    const v = document.querySelector('#via');
    return r && r.textContent.trim().length > 2 && v && /llamada/.test(v.textContent);
  }, { timeout: 120000 });
  const d = await page.evaluate(() => {
    const r = document.querySelector('#resp');
    const citas = [...document.querySelectorAll('#citas *')].map((x) => (x.textContent || '').trim()).filter(Boolean).slice(0, 8);
    return {
      resp: (r.innerText || r.textContent || '').trim(),
      via: document.querySelector('#via').innerText.replace(/\s+/g, ' ').trim(),
      citas,
    };
  });
  console.log('\n════ ' + q + '  (' + (Date.now() - t0) + ' ms)');
  console.log('via  : ' + d.via);
  console.log('citas: ' + (d.citas.join(' | ') || '(sin #citas)'));
  console.log('resp : ' + d.resp.replace(/\s+/g, ' ').slice(0, 900));
}
await nav.close();
