import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage(); const errs = [];
p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 130)));
await p.goto('http://127.0.0.1:8150/#asistente', { waitUntil: 'networkidle0', timeout: 30000 });
await p.waitForSelector('#chat', { timeout: 20000 });
const q = async (s) => {
  const n0 = await p.evaluate(() => document.querySelectorAll('.msg').length);
  await p.evaluate((x) => { document.getElementById('a-q').value = x; document.getElementById('a-form').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true })); }, s);
  await p.waitForFunction((n) => document.querySelectorAll('.msg').length >= n, { timeout: 90000 }, n0 + 2).catch(() => {});
  await new Promise(r => setTimeout(r, 200));
  return p.evaluate(() => { const l = [...document.querySelectorAll('.msg.bot')].pop(); return { chips: [...l.querySelectorAll('.chip')].map((x) => x.innerText), filas: l.querySelectorAll('.fila').length, precios: [...l.querySelectorAll('.fila .p')].map((x) => x.innerText).slice(0, 3), llm: l.querySelector('.llm') ? l.querySelector('.llm').innerText.replace(/\s+/g, ' ').slice(0, 90) : null }; });
};
console.log('GRANDE', JSON.stringify(await q('buscame una casa con el terreno más grande')));
console.log('ORDEN', JSON.stringify(await q('casas ordenadas por m2')));
console.log('PEQUENAS', JSON.stringify(await q('las casas más pequeñas')));
console.log('ERRS', JSON.stringify(errs));
await b.close();
