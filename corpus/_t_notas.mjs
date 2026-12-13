// ¿Las notas que deja la rutina vuelven en el prompt del turno siguiente?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

const notas = ['el usuario pregunta por cifras', 'prefiere respuestas cortas'];
const g = [...base,
  { ns: 'VOZ', subs: ['in'], value: 'que es el digest recalculable' },
  { ns: 'VOZ', subs: ['gen'], value: '0' }, { ns: 'VOZ', subs: ['nt'], value: '0' },
  { ns: 'VOZ', subs: ['focotxt'], value: '' }, { ns: 'VOZ', subs: ['focon'], value: '0' },
  { ns: 'VOZ', subs: ['focoslugs'], value: '' }, { ns: 'VOZ', subs: ['intro'], value: '' },
  { ns: 'VOZ', subs: ['nNotas'], value: String(notas.length) },
  ...notas.map((n, i) => ({ ns: 'VOZ', subs: ['nota', String(i + 1)], value: n }))];

let prompt = '';
const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
  JSON.stringify({ VOZ: rutina }), async (a, b, c, p) => { prompt = String(p); return 'TONO: neutral' + String.fromCharCode(10) + 'ok'; }, null));

const gs = r.globals || g;
const v = (k) => (gs.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
console.log('error:', r.error || 'ninguno');
console.log('lleva "LO QUE HAS APRENDIDO":', prompt.includes('LO QUE HAS APRENDIDO') ? 'SI' : 'NO');
console.log('lleva la 1ª nota:', prompt.includes('el usuario pregunta por cifras') ? 'SI' : 'NO');
console.log('lleva la 2ª nota:', prompt.includes('prefiere respuestas cortas') ? 'SI' : 'NO');
console.log('via:', JSON.stringify(v('via')), '| out:', JSON.stringify(String(v('out')).slice(0, 40)));
