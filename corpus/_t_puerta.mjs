// La puerta completa: ¿la rutina que devuelve el modelo compila Y responde?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const nueva = readFileSync(RAIZ + 'corpus/_nueva.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

try { m.m_compile(nueva); } catch (e) { console.log('NO COMPILA:', String(e).slice(0, 100)); process.exit(1); }
console.log('compila: SI ·', nueva.length, 'chars ·', nueva.split('\n').length, 'lineas');

const g = [...base, { ns: 'VOZ', subs: ['in'], value: 'que es el digest recalculable' },
  { ns: 'VOZ', subs: ['gen'], value: '0' }, { ns: 'VOZ', subs: ['nt'], value: '0' },
  { ns: 'VOZ', subs: ['focotxt'], value: '' }, { ns: 'VOZ', subs: ['focon'], value: '0' },
  { ns: 'VOZ', subs: ['focoslugs'], value: '' }, { ns: 'VOZ', subs: ['intro'], value: '' }];
const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
  JSON.stringify({ VOZ: nueva }), async () => 'TONO: serio' + String.fromCharCode(10) + 'ok del modelo.', null));
const v = (k) => (r.globals.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';

console.log('error:', r.error || 'ninguno');
console.log('via  :', JSON.stringify(v('via')));
console.log('tono :', JSON.stringify(v('tono')));
console.log('out  :', JSON.stringify(String(v('out')).slice(0, 90)));
console.log('');
const pasa = !r.error && String(v('out')).trim() && String(v('via')).trim();
console.log(pasa ? 'LA PUERTA LA DEJA PASAR' : 'LA PUERTA LA RECHAZA');
