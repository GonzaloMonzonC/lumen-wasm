import puppeteer from 'puppeteer-core';
const URL = 'https://lumen-wasm.cadences.app/demo/voz/';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test((document.querySelector('#meta') || {}).textContent || ''), { timeout: 60000 });
const PERFILES = (process.env.PERFILES || 'fab:competidor,fab:cto,fab:explica').split(',');
for (const p of PERFILES) {
  await page.evaluate(() => { try { localStorage.removeItem('lw_voz_mem'); localStorage.removeItem('lw_notas'); localStorage.removeItem('lw_voz_log'); } catch {} });
  await page.select('#perfiles', p);
  await new Promise((r) => setTimeout(r, 900));
  await page.evaluate(() => { document.getElementById('dicho').value = '¿qué te parece LUMEN?'; document.getElementById('va').click(); });
  // esperar a que termine la respuesta (el botón vuelve a estar libre y hay texto)
  await page.waitForFunction(() => {
    const b = document.getElementById('va'); const r = document.getElementById('resp');
    return b && !b.disabled && r && r.innerText.trim().length > 20 && !/pensando/.test(r.innerText);
  }, { timeout: 90000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  const out = await page.evaluate(() => ({
    resp: (document.getElementById('resp') || {}).innerText || '',
    via: (document.getElementById('via') || {}).innerText || '',
  }));
  console.log('\n== ' + p + ' ==\n' + out.resp.slice(0, 600) + '\n[chip] ' + out.via.slice(0, 120));
}
await nav.close();
