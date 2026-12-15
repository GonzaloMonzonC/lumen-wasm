// Banco: el desplegable de perfiles de /demo/voz/ — 8 de fabrica + los tuyos,
// elegir uno carga su rutina y compila; los de fabrica no se borran.
//   node _t_perfiles.mjs                                (sirve site/ local en :8154)
//   VOZ_URL=https://lumen-wasm.cadences.app node ...   (contra produccion)
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || '';
const PORT = process.env.PORT || 8154;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css', '.m': 'text/plain' };
let srv = null;
if (!BASE) {
  const RAIZ = path.resolve(process.cwd(), 'site');
  srv = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '').replace(/\/+$/, '');
      let f = path.join(RAIZ, p);
      if (!f.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
      let st; try { st = await stat(f); } catch { res.writeHead(404); return res.end('no'); }
      if (st.isDirectory()) f = path.join(f, 'index.html');
      const b = await readFile(f);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      res.end(b);
    } catch { res.writeHead(500); res.end('err'); }
  });
  await new Promise((r) => srv.listen(PORT, '127.0.0.1', r));
}
const ORIGEN = BASE || `http://127.0.0.1:${PORT}`;

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n + (extra ? ' · ' + extra : '')); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const page = await nav.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 160)));
await page.goto(`${ORIGEN}/demo/voz/`, { waitUntil: 'domcontentloaded', timeout: 60000 });

// esperar a que carguen los de fabrica
await page.waitForFunction(() => document.querySelectorAll('#perfiles option').length >= 8, { timeout: 60000 });

const opts = await page.$$eval('#perfiles option', (os) => os.map((o) => ({ v: o.value, t: o.textContent })));
const fab = opts.filter((o) => o.v.startsWith('fab:'));
prueba('8 perfiles de fabrica en el desplegable', fab.length === 8, fab.map((o) => o.v.slice(4)).join(', '));
const grupos = await page.$$eval('#perfiles optgroup', (gs) => gs.map((g) => g.label));
prueba('grupo «De fabrica»', grupos.includes('De fabrica'), grupos.join(' | '));

// elegir uno (el cto): carga la rutina, valida y prueba
await page.select('#perfiles', 'fab:cto');
await page.waitForFunction(() => (document.getElementById('rutina').value || '').includes('Marta, CTO'), { timeout: 60000 });
const v = await page.$eval('#rutina', (e) => e.value);
prueba('elegir cto carga SU rutina en el editor', /Marta, CTO/.test(v) && v.includes('VOZ'));
const chip = await page.$eval('#valida', (e) => e.textContent || '');
prueba('la rutina de cto compila (chip)', /compila/.test(chip) && !/no compila/.test(chip), chip);

// volver a explicar
await page.select('#perfiles', 'fab:explica');
await page.waitForFunction(() => !(document.getElementById('rutina').value || '').includes('Marta, CTO'), { timeout: 60000 });
const v2 = await page.$eval('#rutina', (e) => e.value);
prueba('elegir explica restaura la de fabrica', v2.includes('VOZ') && !v2.includes('Marta, CTO'));

// los de fabrica NO se borran: pulsar borrar con un fab seleccionado
await page.select('#perfiles', 'fab:cto');
await page.waitForFunction(() => (document.getElementById('rutina').value || '').includes('Marta, CTO'), { timeout: 60000 });
await page.click('#borrarperfil');
const siguen = await page.$$eval('#perfiles option', (os) => os.filter((o) => o.value.startsWith('fab:')).length);
prueba('borrar no elimina los de fabrica', siguen === 8, 'quedan ' + siguen);

// guardar uno tuyo → aparece en el optgroup Tuyos y sale su rutina
await page.click('#guardarperfil');
const valores = await page.$$eval('#perfiles option', (os) => os.map((o) => o.value));
prueba('perfil tuyo guardado aparece como yo:…', valores.some((x) => x.startsWith('yo:')), valores.filter((x) => x.startsWith('yo:')).join(', '));
const g2 = await page.$$eval('#perfiles optgroup', (gs) => gs.map((g) => g.label));
prueba('grupo «Tuyos»', g2.includes('Tuyos'), g2.join(' | '));

prueba('sin pageerrors', errs.length === 0, errs.join(' | '));
await page.close(); await nav.close(); if (srv) srv.close();
console.log(`\nRESUMEN: ${ok} ok · ${mal} mal`);
process.exit(mal ? 1 : 0);
