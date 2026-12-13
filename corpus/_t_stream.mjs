import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/';
const w = readFileSync(RAIZ + 'pkg/lumen_mlight_bg.wasm');
const URL_JS = pathToFileURL(RAIZ + 'pkg/lumen_mlight.js').href;

/* Instancia NUEVA por ejecución: el motor es puro y reutilizar un módulo ya usado
   reproduce el estado final (medido el 13-dic). Aquí se mide lo que cuesta.      */
let n = 0;
async function instancia() {
  const mod = await import(URL_JS + '?i=' + (++n));
  await mod.default({ module_or_path: w });
  return mod;
}

/* El motor consume un trozo y decide si ya hay una frase que se puede pronunciar.
   Sin G (MLABEL): solo $P y concatenación lineal.                                */
const RUTINA = `STREAM ; consume un trozo y emite las frases ya completas
 N B,KK,OUT
 S B=$G(^VOZ("buf"))_$G(^VOZ("in")),OUT=""
 S KK=$P(B,". ",1)
 I $L(KK)=$L(B) S ^VOZ("buf")=B,^VOZ("out")="" Q
 S ^VOZ("out")=KK_". ",^VOZ("buf")=$P(B,". ",2,99)
 Q
`;

async function paso(globals) {
  const m = await instancia();
  const comp = m.m_compile('D ^STREAM');
  const res = JSON.parse(await m.m_execute_async(comp, JSON.stringify(globals), JSON.stringify({ STREAM: RUTINA }), null, null));
  const v = {};
  for (const g of res.globals || []) v[(g.subs || []).join(',')] = g.value;
  return { out: v.out || '', buf: v.buf || '', error: res.error };
}

// El modelo suelta el texto en trozos DESIGUALES, como un SSE de verdad.
const TROZOS = [
  'LUMEN es un motor ', 'determinista. Corre en el ',
  'navegador y en Rust. ', 'Si no hay red ',
  'sigue funcionando. Un digest es ',
  'una huella recalculable. FIN',
];

let buf = '';
const frases = [];
const tiempos = [];
for (const t of TROZOS) {
  const t0 = performance.now();
  const r = await paso([{ ns: 'VOZ', subs: ['in'], value: t }, { ns: 'VOZ', subs: ['buf'], value: buf }]);
  tiempos.push(performance.now() - t0);
  if (r.error) { console.log('ERROR', r.error); break; }
  buf = r.buf;
  if (r.out) frases.push(r.out.trim());
}

frases.forEach((f, i) => console.log('  frase ' + (i + 1) + ': ' + f));
console.log('resto sin cerrar:', JSON.stringify(buf));
const orden = [...tiempos].sort((a, b) => a - b);
console.log(`trozos: ${tiempos.length} · mediana ${orden[Math.floor(orden.length / 2)].toFixed(1)} ms · máx ${Math.max(...tiempos).toFixed(1)} ms`);
