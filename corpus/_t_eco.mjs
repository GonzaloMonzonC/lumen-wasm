import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const wasmBytes = readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm');
const rutina = readFileSync(RAIZ + 'corpus/eco.m', 'utf8').replace(/\r/g, '');
const rutinas = JSON.stringify({ ECO: rutina });

const casos = [
  ['precio lo fija la regla', 'el precio lo fija la regla no el modelo', 1],
  ['quiero comprar una lavadora', 'el precio lo fija la regla no el modelo', 0],
  ['precio', 'el precio lo fija la regla no el modelo', 0],
  ['el precio lo fija la regla no el modelo', 'el precio lo fija la regla no el modelo', 1],
  ['hola', 'hola', 0],
  ['no se', 'el precio lo fija la regla no el modelo', 0],
];

let bien = 0;
for (const [oido, linea, esperado] of casos) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: wasmBytes });
  const g = JSON.stringify([
    { ns: 'ECO', subs: ['oido'], value: oido },
    { ns: 'ECO', subs: ['linea'], value: linea },
  ]);
  const r = JSON.parse(m.m_execute_routines_out(m.m_compile('D ^ECO'), g, rutinas));
  const buscar = (k) => (r.globals.find((x) => x.ns === 'ECO' && x.subs?.[0] === k) || {}).value;
  const res = Number(buscar('res'));
  const ok = res === esperado;
  bien += ok ? 1 : 0;
  console.log(`${ok ? 'OK  ' : 'FALLO'} "${oido}" -> res=${res} (${buscar('detalle')}) esperado ${esperado}${r.error ? ' error=' + r.error : ''}`);
}
console.log(`\n${bien}/${casos.length} correctos · rutina M, sin JS`);
