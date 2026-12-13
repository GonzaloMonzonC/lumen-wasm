// ¿La longitud configurada cambia de verdad el prompt y la respuesta?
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
async function modelo(prompt, tope) {
  const crudo = await post('https://cadences.app/api/ai-providers/chat-stream-demos', {
    email: 'ecos-free@cadences.ai', provider: 'openrouter', model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: tope, temperature: 0.2, freeOnly: true,
  }, { 'X-ECOS-Session': tok });
  let t = '';
  for (const l of crudo.split('\n')) { if (!l.startsWith('data: ')) continue; try { const d = JSON.parse(l.slice(6)); if (d.text) t += d.text; } catch {} }
  return t.trim();
}
const Q = 'que es el digest recalculable y para que sirve';
for (const [modo, tope] of [['corta', 400], ['normal', 800], ['extensa', 1400]]) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const g = [...base, { ns: 'VOZ', subs: ['in'], value: Q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['nt'], value: '0' }, { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' }, { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' }, { ns: 'VOZ', subs: ['nNotas'], value: '0' },
    { ns: 'VOZ', subs: ['largo'], value: modo }];
  let pr = '';
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
    JSON.stringify({ VOZ: rutina }), async (a, b, c, p) => { pr = String(p); return modelo(String(p), tope); }, async () => 'si'));
  const gs = r.globals || g;
  const out = String((gs.find((x) => x.ns === 'VOZ' && x.subs?.[0] === 'out') || {}).value || '');
  const via = String((gs.find((x) => x.ns === 'VOZ' && x.subs?.[0] === 'via') || {}).value || '');
  const instr = (pr.match(/Responde en espanol[^.]*/) || ['(sin instruccion)'])[0].slice(0, 80);
  console.log(modo.padEnd(9) + ' ' + String(out.length).padStart(4) + ' chars · via ' + via.padEnd(14) + ' · «' + instr + '»');
  await new Promise((s) => setTimeout(s, 500));
}
