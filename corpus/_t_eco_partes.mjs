// Banco del anti-eco POR PARTES del core (extrae partirEco del fuente real de voz.js).
//  node corpus/_t_eco_partes.mjs        sin red, sin wasm
import { readFileSync } from 'node:fs';
import { palabras } from '../demo/voz/core/util.js';

const src = readFileSync(new URL('../demo/voz/core/voz.js', import.meta.url), 'utf8');
const i = src.indexOf('  function partirEco(');
const j = src.indexOf('\n  }', i) + 4;
const partirEco = new Function('palabras', 'ECO_MIN', src.slice(i, j) + '; return partirEco;')(palabras, 2);

const L = 'el precio lo fija la regla no el modelo';
const casos = [
  // los 4 de ?test=eco (demo principal)
  ['precio lo fija la regla quiero devolverlo', L, false, 'quiero devolverlo'],
  ['precio lo fija la regla', L, false, ''],
  ['quiero devolverlo', L, false, 'quiero devolverlo'],
  ['precio', L, false, 'precio'],
  // la linea entera como eco: no queda nada
  ['el precio lo fija la regla no el modelo', L, false, ''],
  // parcial a medias: la ultima palabra es prefijo de la dicha
  ['el precio lo fija la reg', L, true, ''],
  // sin tolerancia, la palabra a medias se queda como resto (y no es eco)
  ['el precio lo fija la reg', L, false, 'reg'],
  // una sola palabra casada (< ECO_MIN) NO es eco
  ['precio', L, false, 'precio'],
  // eco de la frase de espera: `refuerzo` repite la 1ª palabra al hablar (lineaDicha lleva la copia)
  ['perfecto perfecto ya lo tengo', 'Perfecto Perfecto, ya lo tengo aqui.', false, ''],
  ['perfecto perfecto ya lo tengo', 'Perfecto, ya lo tengo aqui.', false, 'perfecto perfecto ya lo tengo'],
];

let ok = 0;
for (const [oido, linea, parc, esperado] of casos) {
  const p = partirEco(oido, linea, parc);
  const bien = (p.resto || '') === esperado;
  ok += bien ? 1 : 0;
  console.log((bien ? 'OK   ' : 'FALLO') + ' ' + JSON.stringify(oido) + ' parcial=' + parc +
    ' -> eco=' + JSON.stringify(p.eco) + ' resto=' + JSON.stringify(p.resto) + ' n=' + p.n);
}
console.log(ok + '/' + casos.length + ' correctos');
process.exit(ok === casos.length ? 0 : 1);
