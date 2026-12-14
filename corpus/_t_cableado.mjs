// Banco de CABLEADO de la UI (tras extraer el core): mueve cada control y pulsa cada
// botón de la página y exige que ningún handler lance un pageerror.
// node _t_cableado.mjs        (VOZ_URL=http://127.0.0.1:8148)
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.querySelector('#meta').textContent), { timeout: 60000 });
prueba('la página carga el corpus', true);

const antes = () => errores.length;
const cambio = async (id, valor) => {
  const n0 = antes();
  const hecho = await page.evaluate((id, valor) => {
    const el = document.getElementById(id);
    if (!el) return 'no existe';
    if (el.tagName === 'SELECT' && !Array.from(el.options).some((o) => o.value === valor)) return 'sin opción ' + valor;
    el.value = valor;
    el.dispatchEvent(new Event('change'));
    return 'ok';
  }, id, valor);
  await new Promise((r) => setTimeout(r, 150));
  prueba(`cambiar #${id} = ${valor}`, hecho === 'ok' && errores.length === n0, hecho + (errores.length > n0 ? ' · ' + errores[errores.length - 1] : ''));
};
const clic = async (id, preparar) => {
  const n0 = antes();
  const hecho = await page.evaluate((id, preparar) => {
    const el = document.getElementById(id);
    if (!el) return 'no existe';
    if (preparar === 'confirmNo') window.confirm = () => false;
    el.click();
    return 'ok';
  }, id, preparar);
  await new Promise((r) => setTimeout(r, 400));
  prueba(`pulsar #${id}`, hecho === 'ok' && errores.length === n0, hecho + (errores.length > n0 ? ' · ' + errores[errores.length - 1] : ''));
};

await cambio('proveedor', 'free');
await cambio('proveedor', 'auto');
await cambio('largo', 'normal');
await cambio('largo', 'extensa');
await cambio('cultura', 'mx');
await cambio('cultura', 'es');
await cambio('motorvoz', 'silencio');
await cambio('motorvoz', 'navegador');
await cambio('voceco', 'carina');
await cambio('vozecos', 'aquila');
const hayVoces = await page.evaluate(() => { const el = document.getElementById('voznav'); return !!el && Array.from(el.options).some((o) => o.value); });
if (hayVoces) await cambio('voznav', await page.evaluate(() => document.getElementById('voznav').value));
else console.log('  --  #voznav: Chrome headless sin voces del sistema (se salta)');

await clic('probadvoz');
await clic('pararvoz');
await clic('pausarvoz');
await clic('restaurar');
await clic('borrar', 'confirmNo');

// valor de los selects refleja el estado interno
const estado = await page.evaluate(() => ({
  proveedor: document.getElementById('proveedor').value,
  largo: document.getElementById('largo').value,
  cultura: document.getElementById('cultura').value,
  motor: document.getElementById('motorvoz').value,
  rutinaOk: document.getElementById('rutina').value.includes('VOZ'),
  valida: (document.getElementById('valida') || {}).textContent || '',
}));
prueba('los selects conservan su valor', estado.proveedor === 'auto' && estado.largo === 'extensa' && estado.cultura === 'es' && estado.motor === 'navegador', JSON.stringify(estado));
prueba('la rutina sigue puesta y compila', estado.rutinaOk && /compila/.test(estado.valida), JSON.stringify(estado.valida));
prueba('cero pageerrors en todo el recorrido', errores.length === 0, errores.slice(0, 2).join(' | '));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
