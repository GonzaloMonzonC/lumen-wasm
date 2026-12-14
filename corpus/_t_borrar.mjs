// ¿«borrar memoria» limpia también el registro del informe? (antes no)
// node _t_borrar.mjs
import puppeteer from 'puppeteer-core';
const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };
const dialogos = [];
p.on('dialog', async (d) => { dialogos.push(d.message()); await d.accept(); });
await p.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 2500));

// memoria (2 turnos) + registro (3 turnos)
await p.evaluate(() => {
  localStorage.setItem('lw_voz_mem', JSON.stringify({ turnos: [{ u: 'a', a: 'b' }, { u: 'c', a: 'd' }] }));
  localStorage.setItem('lw_voz_log', JSON.stringify([
    { i: 1, t: '2026-12-14T10:00:00Z', u: 'q1', a: 'r1', via: 'rag+modelo', ms: 1, docs: [] },
    { i: 2, t: '2026-12-14T10:01:00Z', u: 'q2', a: 'r2', via: 'rag+modelo', ms: 1, docs: [] },
    { i: 3, t: '2026-12-14T10:02:00Z', u: 'q3', a: 'r3', via: 'rag+modelo', ms: 1, docs: [] },
  ]));
});
await p.reload({ waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 2500));

const antes = await p.evaluate(() => ({
  mem: JSON.parse(localStorage.getItem('lw_voz_mem') || '{}').turnos?.length || 0,
  log: JSON.parse(localStorage.getItem('lw_voz_log') || '[]').length,
  boton: !!document.getElementById('borrar'),
}));
console.log('  antes: memoria=' + antes.mem + ' · registro=' + antes.log);
prueba('hay botón borrar memoria', antes.boton);

await p.evaluate(() => document.getElementById('borrar').click());
await new Promise((r) => setTimeout(r, 800));

const despues = await p.evaluate(() => ({
  mem: localStorage.getItem('lw_voz_mem'),
  log: localStorage.getItem('lw_voz_log'),
  ctx: (document.getElementById('ctx').textContent || '').trim(),
}));
console.log('  aviso: ' + JSON.stringify(dialogos[0] || '(ninguno)'));
prueba('pide confirmación', dialogos.length === 1);
prueba('el aviso menciona el informe y los 3 turnos', /informe/i.test(dialogos[0] || '') && /3 turno/.test(dialogos[0] || ''), dialogos[0] || '');
prueba('borra la memoria', despues.mem === null);
prueba('borra el registro del informe', despues.log === null, String(despues.log));
prueba('limpia el contexto en pantalla', despues.ctx === '—' || despues.ctx === '', despues.ctx);

// y el informe ya no muestra turnos
await p.goto(BASE + '/demo/voz/informe.html?nivel=medio&e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 700));
const txt = await p.evaluate(() => document.getElementById('cuerpo').innerText);
prueba('el informe sale vacío', /vac[íi]o/i.test(txt), txt.slice(0, 60));

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await b.close();
process.exit(mal ? 1 : 0);
