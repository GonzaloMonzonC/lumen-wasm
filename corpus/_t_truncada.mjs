// ¿La prueba en seco distingue una rutina buena de una truncada que compila?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const buena = readFileSync(RAIZ + 'demo/voz/voz.m', 'utf8').replace(/\r/g, '');
const corpus = JSON.parse(readFileSync(RAIZ + 'demo/rag/corpus.json', 'utf8')).docs;
const base = corpus.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));

// truncada a 70% por líneas, como la devolvió el modelo
const lineas = buena.split('\n');
const truncada = lineas.slice(0, Math.floor(lineas.length * 0.7)).join('\n');

async function seco(texto, pregunta = 'que es el digest recalculable') {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  let compila = true, errComp = '';
  try { m.m_compile('D ^VOZ'); m.m_compile(texto); } catch (e) { compila = false; errComp = String(e).slice(0, 60); }
  if (!compila) return { compila, errComp, out: '', via: '' };
  const g = [...base, { ns: 'VOZ', subs: ['in'], value: pregunta }, { ns: 'VOZ', subs: ['gen'], value: '0' },
    { ns: 'VOZ', subs: ['nt'], value: '0' }, { ns: 'VOZ', subs: ['focotxt'], value: '' },
    { ns: 'VOZ', subs: ['focon'], value: '0' }, { ns: 'VOZ', subs: ['focoslugs'], value: '' },
    { ns: 'VOZ', subs: ['intro'], value: '' }];
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^VOZ'), JSON.stringify(g),
    JSON.stringify({ VOZ: texto }), async () => 'TONO: neutral' + String.fromCharCode(10) + 'ok.', null));
  const v = (k) => (r.globals.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
  return { compila, errComp, out: v('out'), via: v('via'), error: r.error };
}

const a = await seco(buena);
console.log('RUTINA BUENA    compila:', a.compila, '| via:', a.via, '| out:', JSON.stringify(String(a.out).slice(0, 60)));

const b = await seco(truncada);
console.log('RUTINA TRUNCADA compila:', b.compila, '| via:', JSON.stringify(b.via), '| out:', JSON.stringify(String(b.out).slice(0, 60)), '| error:', b.error);

console.log('');
console.log('la buena pasa el filtro:', a.out && a.via ? 'OK' : 'FALLA');
console.log('la truncada lo suspende:', !b.out || !b.via ? 'OK (la caza)' : 'FALLA (se colaria)');
