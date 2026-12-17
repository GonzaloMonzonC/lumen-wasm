// Ronda de preguntas generadas por Poli (personalidades), Smith y Zalo -> a la demo del nodo.
//   node corpus/_t_ronda.mjs
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const DIR = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/corpus/_ronda/';
const PREGS = JSON.parse(fs.readFileSync(DIR + 'preguntas.json', 'utf8'));
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const URL = 'https://lumen-wasm.cadences.app/demo/voz/?e2e=1';

const nav = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const page = await nav.newPage();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });

const res = [];
let i = 0;
for (const p of PREGS) {
  i++;
  await page.evaluate(() => { document.querySelector('#resp').textContent = ''; document.querySelector('#via').textContent = ''; });
  await page.$eval('#dicho', (el, v) => { el.value = v; }, p.q);
  const t0 = Date.now();
  try {
    await page.click('#va');
    await page.waitForFunction(() => {
      const r = document.querySelector('#resp'); const v = document.querySelector('#via');
      return r && r.textContent.trim().length > 2 && v && /llamada/.test(v.textContent);
    }, { timeout: 120000 });
  } catch { /* deja resp vacía */ }
  const d = await page.evaluate(() => {
    const r = document.querySelector('#resp');
    const citas = [...document.querySelectorAll('#citas *')].map((x) => (x.textContent || '').trim()).filter(Boolean);
    return {
      resp: (r.innerText || r.textContent || '').trim(),
      via: document.querySelector('#via').innerText.replace(/\s+/g, ' ').trim(),
      citas: [...new Set(citas.filter((c) => c && !/^\+/.test(c) && c !== 'hablar de esto'))].slice(0, 5),
    };
  });
  const ms = Date.now() - t0;
  res.push({ ...p, ms, resp: d.resp, via: d.via, citas: d.citas });
  const v = (d.via.match(/(rag \+ modelo|foco\+modelo|mapa\+modelo|sin-documentar|rag-sin-modelo|opini[oó]n|regla|charla)/) || ['?'])[0];
  console.log(String(i).padStart(2, '0') + ' [' + p.persona + '] ' + v + ' · ' + ms + ' ms · citas: ' + d.citas.slice(0, 2).join(' | ').slice(0, 80));
  console.log('    ' + d.resp.replace(/\s+/g, ' ').slice(0, 190));
}
fs.writeFileSync(DIR + 'respuestas.json', JSON.stringify(res, null, 1), 'utf8');
console.log('\nGuardado: ' + DIR + 'respuestas.json (' + res.length + ')');
await nav.close();
