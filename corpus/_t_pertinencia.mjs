// Foco por pertinencia: si el foco no toca la pregunta, se aparta para ese turno.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const rutina = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const rutinas = JSON.stringify({ VOZ: rutina });
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

function textoFoco(slugs) {
  const partes = [];
  for (const slug of slugs) {
    const docs = corpus.filter((d) => d.id.split('#')[0] === slug).slice(0, 2);
    if (!docs.length) continue;
    const limpio = docs.map((d) => d.x).join(' ').replace(/\s*\|\s*/g, ' · ').replace(/\s+/g, ' ');
    partes.push('[' + slug + '] ' + limpio.slice(0, 450));
  }
  return { txt: partes.join('\n\n').slice(0, 900), n: partes.length };
}

async function corrida(q, slugs) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const F = textoFoco(slugs);
  const globals = [...base,
    { ns: 'VOZ', subs: ['in'], value: q }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['focotxt'], value: F.txt }, { ns: 'VOZ', subs: ['focon'], value: String(F.n) },
    { ns: 'VOZ', subs: ['focoslugs'], value: slugs.join('|') }, { ns: 'VOZ', subs: ['nt'], value: '0' }];
  let prompt = '';
  const cb = async (id, prov, mod, p) => { prompt = String(p); return 'TONO: neutral\nok.'; };
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(globals), rutinas, cb, null));
  const g = (k) => (r.globals || []).find((x) => x.ns === 'VOZ' && x.subs?.[0] === k)?.value;
  return { via: g('via'), aviso: g('aviso'), focoEnPrompt: prompt.includes('DOCUMENTOS EN FOCO'), error: r.error };
}

const q = 'que es el digest recalculable';

const a = await corrida(q, ['adr/adr-006-faro-foro', 'adr/adr-004-descubrimiento']);
console.log('A) foco de OTRO tema  ->', 'via:', a.via, '| foco en prompt:', a.focoEnPrompt, '| aviso:', (a.aviso || '').slice(0, 60));

const b = await corrida(q, ['protocol/digest-recalculable']);
console.log('B) foco DEL tema      ->', 'via:', b.via, '| foco en prompt:', b.focoEnPrompt, '| aviso:', b.aviso || '(ninguno)');

console.log('');
console.log('A debe: foco apartado + aviso.  B debe: foco usado, sin aviso.');
console.log('A', !a.focoEnPrompt && a.aviso ? 'OK' : 'FALLA');
console.log('B', b.focoEnPrompt && !b.aviso ? 'OK' : 'FALLA');
