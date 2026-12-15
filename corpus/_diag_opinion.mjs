import puppeteer from 'puppeteer-core';
const URL = 'https://lumen-wasm.cadences.app/demo/voz/';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test((document.querySelector('#meta') || {}).textContent || ''), { timeout: 60000 });
const PERFILES = (process.env.PERFILES || 'fab:competidor,fab:cto,fab:explica').split(',');
for (const p of PERFILES) {
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => /trozos de \d+ documentos/.test((document.querySelector('#meta') || {}).textContent || ''), { timeout: 60000 });
  await page.select('#perfiles', p);
  await new Promise((r) => setTimeout(r, 2500));
  console.log('[rutina]', await page.evaluate(() => { const t = document.getElementById('rutina'); return t ? (t.value.includes('OPIN') ? 'tiene OPIN' : 'SIN OPIN, len=' + t.value.length) : 'no hay'; }));
  await page.evaluate(() => { const d = document.getElementById('dicho'); d.value = 'que opinas de lumen'; d.dispatchEvent(new Event('input', {bubbles:true})); document.getElementById('va').click(); });
  // esperar a que termine la respuesta (el botón vuelve a estar libre y hay texto)
  await page.waitForFunction(() => {
    const b = document.getElementById('va'); const r = document.getElementById('resp');
    return b && !b.disabled && r && r.innerText.trim().length > 20 && !/pensando/.test(r.innerText);
  }, { timeout: 90000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 1500));
  const out = await page.evaluate(() => ({
    resp: (document.getElementById('resp') || {}).innerText || '',
    via: (document.getElementById('via') || {}).innerText || '',
    eco: (document.getElementById('eco') || {}).innerText || '',
    mem: (() => { try { return (JSON.parse(localStorage.getItem('lw_voz_mem') || '{}').turnos || []).slice(-2); } catch { return null; } })(),
  }));
  console.log('\n== ' + p + ' ==\n' + out.resp.slice(0, 300) + '\n[chip] ' + out.via.slice(0, 100));
  console.log('[eco] ' + out.eco.slice(0, 200));
  console.log('[mem] ' + JSON.stringify(out.mem).slice(0, 300));
}
await nav.close();
