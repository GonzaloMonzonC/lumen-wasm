// Comprueba SOLO la marca de fase: no llama a ningun modelo (devuelve 'NADA').
// Uso: node _t_paso.mjs "pregunta"
import fs from 'fs';
import path from 'path';
import { readFileSync } from 'fs';
const { default: init, m_compile, m_execute_async } = await import('../npm/pkg/lumen_mlight.js');
await init({ module_or_path: readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/pkg/lumen_mlight_bg.wasm') });
const dir = path.resolve('../demo');
const corpus = JSON.parse(fs.readFileSync(path.join(dir, 'rag/corpus.json'), 'utf8'));
const voz = fs.readFileSync(path.join(dir, 'voz/voz.m'), 'utf8');
const base = corpus.docs.map((d) => ({ ns: 'RAG', subs: ['doc', d.id, 'texto'], value: d.x }));
const q = process.argv[2] || 'cual es la capital de Francia';
let primero = '';
const cb = async (id, prov, model, prompt) => { if (!primero) primero = String(prompt).slice(0, 60); return 'NADA'; };
const g = [...base,
  { ns: 'VOZ', subs: ['in'], value: q },
  { ns: 'VOZ', subs: ['gen'], value: '0' },
  { ns: 'VOZ', subs: ['nt'], value: '0' },
  { ns: 'VOZ', subs: ['focotxt'], value: '' },
  { ns: 'VOZ', subs: ['focon'], value: '0' },
  { ns: 'VOZ', subs: ['focoslugs'], value: '' },
  { ns: 'VOZ', subs: ['intro'], value: '' },
  { ns: 'VOZ', subs: ['dominio'], value: process.env.DOM === '1' ? '1' : '0' },
  // DOMQ explicito manda; si no se pasa, hereda de DOM (como antes de separarlos)
  { ns: 'VOZ', subs: ['dominioq'], value: process.env.DOMQ !== undefined ? (process.env.DOMQ === '1' ? '1' : '0') : (process.env.DOM === '1' ? '1' : '0') },
  { ns: 'VOZ', subs: ['largo'], value: 'normal' }];
const r = JSON.parse(await m_execute_async(m_compile('D ^VOZ'), JSON.stringify(g), JSON.stringify({ VOZ: voz }), cb, null));
const v = (k) => (r.globals.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
const m = primero.match(/^\[PASO:([A-Z]+)\]/);
console.log('pregunta   :', q);
console.log('marca      :', m ? m[1] : '(ninguna)');
console.log('via        :', v('via'));
const ctx = v('ctx') || '';
const m2 = ctx.match(/(s=([d.]+))/);
console.log('score 1er trozo:', m2 ? m2[1] : '(sin trozos)');
console.log('trozo 1:', ctx.split(String.fromCharCode(10))[0].slice(0,90));
console.log('error motor:', r.error || 'no');
