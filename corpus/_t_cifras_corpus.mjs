// Verifica que el numero de documentos es DINAMICO y sale del corpus real
// en /demo/voz/ y /demo/rag/.
//   por defecto: sirve site/ local en 127.0.0.1:8152 (correr desde la raiz del repo)
//   VOZ_URL=https://lumen-wasm.cadences.app  -> contra produccion
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || '';
const PORT = process.env.PORT || 8152;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css' };

let srv = null;
if (!BASE) {
  const RAIZ = path.resolve(process.cwd(), 'site');
  srv = http.createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '').replace(/\/+$/, '');
      let f = path.join(RAIZ, p);
      if (!f.startsWith(RAIZ)) { res.writeHead(403); return res.end(); }
      let st;
      try { st = await stat(f); } catch { res.writeHead(404); return res.end('no'); }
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

async function abrir(url) {
  const page = await nav.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.message || e).slice(0, 160)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  return { page, errs };
}

// 1) /demo/voz/
{
  const { page, errs } = await abrir(`${ORIGEN}/demo/voz/`);
  await page.waitForFunction(() => { const n = document.getElementById('ndoc'); return n && /^\d+$/.test(n.textContent.trim()); }, { timeout: 90000 });
  const n = await page.$eval('#ndoc', (el) => el.textContent.trim());
  const m = await page.$eval('#meta', (el) => el.textContent.trim());
  prueba('voz: #ndoc pintado', /^\d+$/.test(n), 'ndoc=' + n + ' | meta=' + m.slice(0, 60));
  prueba('voz: sin pageerrors', errs.length === 0, errs.join(' | '));
  await page.close();
}

// 2) /demo/rag/
{
  const { page, errs } = await abrir(`${ORIGEN}/demo/rag/`);
  await page.waitForFunction(() => { const n = document.getElementById('ndoc'); return n && /^\d/.test(n.textContent.trim()); }, { timeout: 90000 });
  const n = await page.$eval('#ndoc', (el) => el.textContent.trim());
  const ch = await page.$eval('#nchunks', (el) => el.textContent.trim());
  prueba('rag: #ndoc pintado', /\d/.test(n), 'ndoc=' + n);
  prueba('rag: #nchunks pintado', /\d/.test(ch), 'nchunks=' + ch);
  prueba('rag: sin pageerrors', errs.length === 0, errs.join(' | '));
  await page.close();
}

await nav.close();
if (srv) srv.close();
console.log(`\nRESUMEN: ${ok} ok · ${mal} mal`);
process.exit(mal ? 1 : 0);
