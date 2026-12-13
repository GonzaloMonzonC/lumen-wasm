// Prompt REAL de la demo contra el nodo del Asus (DS + memoria)
import { readFileSync } from 'node:fs';
const K = readFileSync('C:/tmp/vozdemo.key', 'utf8').trim();
const docs = JSON.parse(readFileSync('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/rag/corpus.json', 'utf8')).docs;
const trozos = docs.filter((d) => d.id.startsWith('protocol/digest-recalculable#')).slice(0, 3)
  .map((d) => '— [' + d.id + '] ' + d.x.slice(0, 700)).join('\n');

const prompt = 'Responde en espanol con detalle y de forma extensa: 8 a 12 frases, con apartados cortos si ayuda. '
  + 'Usa los TROZOS y di que es, como funciona y para que sirve, con las cifras que aparezcan. '
  + 'TROZOS DEL RESTO DE LA DOCUMENTACION:' + trozos + ' PREGUNTA:que es el digest recalculable y para que sirve';

const t0 = Date.now();
const r = await fetch('http://192.168.1.20:8142/v1/chat/completions', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + K },
  body: JSON.stringify({ model: 'lumen-ds-memory-plus', messages: [{ role: 'user', content: String(prompt).replace(/^\[PASO:[A-Z]+\]/, '') }], max_tokens: 1400 }),
});
const d = await r.json();
if (d.error) { console.log('ERROR:', JSON.stringify(d.error).slice(0, 200)); process.exit(1); }
const c = (d.choices || [{}])[0].message?.content || '';
console.log('modelo:', d.model, '·', c.length, 'chars ·', Date.now() - t0, 'ms');
console.log('menciona "recalcular":', /recalcul/i.test(c) ? 'SI' : 'NO');
console.log('menciona "divergencia":', /divergen|divergencia/i.test(c) ? 'SI' : 'NO');
console.log('--------------------------------------------------');
console.log(c.slice(0, 900));
