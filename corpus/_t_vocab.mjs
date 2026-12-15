// Banco del corrector de dictado (demo/voz/vocabulario.js + vocabulario.json) — puro.
//   node corpus/_t_vocab.mjs
import { readFileSync } from 'node:fs';
import { crearCorrector, claveFonetica, distancia } from '../demo/voz/vocabulario.js';

const vocab = JSON.parse(readFileSync(new URL('../demo/voz/vocabulario.json', import.meta.url), 'utf8'));
const c = crearCorrector(vocab.terminos || []);

let ok = 0, mal = 0;
const prueba = (n, got, esperado) => {
  const bien = got === esperado;
  if (bien) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + ' · got ' + JSON.stringify(got) + ' esperado ' + JSON.stringify(esperado)); }
};

prueba('clave: salo == zalo', claveFonetica('salo'), claveFonetica('zalo'));
prueba('clave: bega == vega (b/v)', claveFonetica('bega'), claveFonetica('vega'));
prueba('clave: kiero == quiero (qu→k)', claveFonetica('kiero'), claveFonetica('quiero'));
prueba('distancia: casa/caza = 1', distancia('casa', 'caza'), 1);

prueba('«salo» → Zalo', c.corregir('quiero saber de salo'), 'quiero saber de Zalo');
prueba('«lumen» → LUMEN', c.corregir('que es lumen'), 'que es LUMEN');
prueba('«pdb» → PDB', c.corregir('que es la pdb'), 'que es la PDB');
prueba('«neferu» → Neferu', c.corregir('lo que dice neferu'), 'lo que dice Neferu');
prueba('conserva signos: «¿qué es zalo?»', c.corregir('¿qué es zalo?'), '¿qué es Zalo?');
prueba('«mvm» → MVM', c.corregir('el mvm'), 'el MVM');
prueba('«quic» → QUIC', c.corregir('esto usa quic'), 'esto usa QUIC');

// palabras normales que NO deben tocarse
const intactas = [
  'el precio lo fija la regla no el modelo',
  'pala sala sale solo casa mitad verde valle',
  '¿cómo funciona el digest recalculable?',
  'y si se cae internet qué pasa',
  'valla a comprar pan al mercado',
];
for (const f of intactas) prueba('intacta: ' + f.slice(0, 28), c.corregir(f), f);

console.log('\n' + ok + '/' + (ok + mal) + ' correctos · vocabulario de ' + (vocab.terminos || []).length + ' terminos');
process.exit(mal ? 1 : 0);
