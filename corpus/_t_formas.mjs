import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/';
const wasmBytes = readFileSync(RAIZ + 'pkg/lumen_mlight_bg.wasm');

async function instancia(n = 0) {
  const m = await import(pathToFileURL(RAIZ + 'pkg/lumen_mlight.js').href + '?n=' + n + Math.random());
  await m.default({ module_or_path: wasmBytes });
  return m;
}

// 1) ¿qué forma de "rutinas" acepta?
const cuerpo = 'S ^T("a")=42';
const m = await instancia(1);
const prog = m.m_compile('D ECO');
const formas = {
  'array {name,text}': JSON.stringify([{ name: 'ECO', text: cuerpo }]),
  'array {nombre,cuerpo}': JSON.stringify([{ nombre: 'ECO', cuerpo }]),
  objeto: JSON.stringify({ ECO: cuerpo }),
  'array de strings': JSON.stringify(['ECO ' + cuerpo]),
};
for (const [nom, r] of Object.entries(formas)) {
  try {
    const g = JSON.parse(m.m_execute_routines_out(prog, '[]', r));
    console.log(nom.padEnd(24), '-> globals:', JSON.stringify(g.globals || []).slice(0, 60), '| error:', g.error || '-');
  } catch (e) {
    console.log(nom.padEnd(24), '-> EXCEPCION', String(e).slice(0, 80));
  }
}
