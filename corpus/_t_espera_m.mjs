// Banco de EQUIVALENCIA: la rutina M-Light demo/voz/espera.m (en la MVM wasm) debe dar
// los MISMOS ms que el oráculo JS demo/voz/endpoint.js › esperaSemantica().
//   node corpus/_t_espera_m.mjs
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { esperaSemantica } from '../demo/voz/endpoint.js';

const RAIZ = new URL('../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

const rutina = readFileSync(new URL('../demo/voz/espera.m', import.meta.url), 'utf8');
let comp;
try {
  comp = m.m_compile(rutina);
} catch (e) {
  console.log('MAL compilar espera.m: ' + e);
  process.exit(1);
}

function esperaM(texto, { esIOS = false, eagerness = 'auto' } = {}) {
  const gl = JSON.stringify([
    { ns: 'VOZ', subs: ['in'], value: String(texto) },
    { ns: 'VOZ', subs: ['ios'], value: esIOS ? '1' : '0' },
    { ns: 'VOZ', subs: ['eager'], value: eagerness },
  ]);
  return Number(String(m.m_execute(comp, gl)).trim());
}

const casos = [
  ['', {}],
  ['', { esIOS: true }],
  ['¿qué es el digest recalculable?', {}],
  ['¿qué es el digest recalculable?', { esIOS: true }],
  ['eso dice la documentacion.', {}],
  ['muy bien!', {}],
  ['quiero saber del protocolo y', {}],
  ['quiero saber del protocolo y', { esIOS: true }],
  ['me gustaría saber que', {}],
  ['la', {}],
  ['de', {}],
  ['el diseno tiene cinco piezas de reconvergencia', {}],
  ['eso es', {}],
  ['que es el protocolo', {}],
  ['¿que es el protocolo', {}],
  ['como funciona la reconvergencia', {}],
  ['por que se usa', {}],
  ['cuanto cuesta el proyecto', {}],
  ['cual es el digest', {}],
  ['que es el protocolo y', {}],
  ['quiero saber del protocolo', {}],
  ['reconvergencia', { eagerness: 'high' }],
  ['reconvergencia', { eagerness: 'low' }],
  ['¿qué es?', { eagerness: 'high' }],
  ['quiero saber y', { esIOS: true, eagerness: 'low' }],
  ['QUE ES EL PROTOCOLO', {}],
  ['  me gustaria saber  ', {}],
  ['cómo funciona', {}],
  ['cuándo se usa', {}],
];

let ok = 0, mal = 0;
for (const [texto, op] of casos) {
  const esperado = esperaSemantica(texto, op);
  let got;
  try { got = esperaM(texto, op); } catch (e) { got = 'ERR ' + e; }
  const bien = got === esperado;
  if (bien) { ok++; console.log('  ok   ' + JSON.stringify(texto).slice(0, 46).padEnd(46) + ' ' + JSON.stringify(op) + ' → ' + got); }
  else { mal++; console.log('  MAL  ' + JSON.stringify(texto).slice(0, 46).padEnd(46) + ' ' + JSON.stringify(op) + ' → M=' + got + ' JS=' + esperado); }
}
console.log('\n' + ok + '/' + (ok + mal) + ' equivalentes (MVM = JS)');
process.exit(mal ? 1 : 0);
