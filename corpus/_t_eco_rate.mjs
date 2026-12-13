// ¿Cuántas veces el modelo devuelve el prompt (eco) y cuánto miden las respuestas?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const CAB = { 'Content-Type': 'application/json', Origin: 'https://lumen-wasm.cadences.app',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
  Accept: 'application/json, text/event-stream' };
const post = async (u, c, x = {}) => (await fetch(u, { method: 'POST', headers: { ...CAB, ...x }, body: JSON.stringify(c) })).text();
const tok = JSON.parse(await post('https://cadences.app/api/session', {})).token;
async function modelo(prompt) {
  const crudo = await post('https://cadences.app/api/ai-providers/chat-stream-demos', {
    email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b:free',
    messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 700, temperature: 0.2, freeOnly: true,
  }, { 'X-ECOS-Session': tok });
  let t = '';
  for (const l of crudo.split('\n')) { if (!l.startsWith('data: ')) continue; try { const d = JSON.parse(l.slice(6)); if (d.text) t += d.text; } catch {} }
  return t.trim();
}
const QS = ['que es la PDB', 'que es un digest recalculable', 'cuantos devices tiene el motor',
  'como se autentica un nodo', 'que es el epoch', 'que es M-Light'];
let eco = 0, largos = [];
for (const q of QS) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const g = [...base, { ns: 'VOZ', subs: ['in'], value: q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['nt'], value: '8' },
    ...[1,2,3,4,5,6,7,8].flatMap((i) => ([
      { ns: 'VOZ', subs: ['turno', String(i), 'u'], value: 'pregunta ' + i + ' sobre el rag y los trozos' },
      { ns: 'VOZ', subs: ['turno', String(i), 'a'], value: 'respuesta ' + i + ' con detalle de la documentacion y sus cifras medidas' }])), { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' }, { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' }, { ns: 'VOZ', subs: ['nNotas'], value: '0' }];
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
    JSON.stringify({ VOZ: rutina }), async (a, b, c, p) => modelo(String(p)), async () => 'si'));
  const gs = r.globals || g;
  const v = (k) => (gs.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
  const out = String(v('out'));
  const esEco = String(v('via')) === 'eco-del-prompt';
  if (esEco) eco++; else largos.push(out.length);
  console.log((esEco ? 'ECO ' : '  ok') + ' ' + String(out.length).padStart(4) + ' chars · ' + q + ' -> ' + out.replace(/\s+/g, ' ').slice(0, 70));
  await new Promise((s) => setTimeout(s, 400));
}
const med = largos.sort((a, b) => a - b)[Math.floor(largos.length / 2)] || 0;
console.log('\neco: ' + eco + '/' + QS.length + ' · respuestas buenas: ' + largos.length + ' · mediana ' + med + ' chars');
