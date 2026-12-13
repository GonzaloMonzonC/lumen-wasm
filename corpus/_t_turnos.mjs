// Memoria por TURNOS: se pasan como globals y el motor compone el prompt.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const rutinas = JSON.stringify({ VOZ: rutina });
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const NL = String.fromCharCode(10);

async function corrida(q, turnos) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const ultimos = turnos.slice(-4);
  const globals = [...base,
    { ns: 'VOZ', subs: ['in'], value: q },
    { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['nt'], value: String(ultimos.length) },
    ...ultimos.flatMap((t, i) => ([
      { ns: 'VOZ', subs: ['turno', String(i + 1), 'u'], value: t.u },
      { ns: 'VOZ', subs: ['turno', String(i + 1), 'a'], value: t.a },
    ]))];
  let prompt = '';
  const cb = async (id, prov, model, p) => { prompt = String(p); return 'TONO: neutral\nRespuesta de prueba.'; };
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(globals), rutinas, cb, null));
  const g = (k) => (r.globals || []).find((x) => x.ns === 'VOZ' && x.subs?.[0] === k)?.value;
  return { prompt, out: g('out'), via: g('via'), error: r.error };
}

const turnos = [];
for (let i = 1; i <= 6; i++) turnos.push({ u: 'pregunta ' + i, a: 'respuesta ' + i + ' con su frase completa.' });

const r = await corrida('que es el digest recalculable', turnos);
console.log('error:', r.error, '| via:', r.via, '| prompt', r.prompt.length, 'chars');
console.log('lleva HISTORIAL:', r.prompt.includes('HISTORIAL') ? 'SI' : 'NO');
console.log('inicio:', r.prompt.split(NL).filter((l) => l.includes('HISTORIAL') || l.includes('U: ')).join(' // ').slice(0, 220));
const lleva = (n) => r.prompt.includes('pregunta ' + n);
console.log('turnos en el prompt:', [1, 2, 3, 4, 5, 6].filter(lleva).map((n) => 'U' + n).join(' ') || 'ninguno');
console.log('NO 1 y 2:', !lleva(1) && !lleva(2) ? 'OK' : 'FALLA');
console.log('SI 3..6:', [3, 4, 5, 6].every(lleva) ? 'OK' : 'FALLA');
console.log('turno entero:', r.prompt.includes('respuesta 6 con su frase completa.') ? 'OK' : 'FALLA');
