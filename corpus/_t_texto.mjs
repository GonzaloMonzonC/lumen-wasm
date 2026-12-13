// Banco de la limpieza de texto (lo que se pinta y lo que se pronuncia).
// node _t_texto.mjs
import { limpiarCitas, paraVoz } from '../demo/voz/texto.js';

let ok = 0, mal = 0;
const prueba = (n, cond, extra = '') => { if (cond) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

// el caso REAL medido en produccion (14-dic)
const real = 'Cero: el software es MIT, sin suscripción, ni precio por token, ni por usuario — lo único que cuesta es la máquina donde corre (binario de ~4 MB) [architecture/faq-evaluadores#0].';
{
  const l = limpiarCitas(real);
  prueba('quita la cita del trozo', !/#0\]/.test(l) && !/architecture/.test(l), l.slice(0, 80));
  prueba('no se come el texto de al lado', l.includes('binario de ~4 MB'), l.slice(-60));
  prueba('cierra bien la frase', /MB\)\.$/.test(l), JSON.stringify(l.slice(-20)));
}
{
  prueba('deja intactos los corchetes que no son citas',
    limpiarCitas('el formato [datos:x] sigue') === 'el formato [datos:x] sigue');
  prueba('no toca un [texto] normal', limpiarCitas('mira [esto] aquí') === 'mira [esto] aquí');
}
{
  const v = paraVoz('## Título\n- punto uno **fuerte**\n> cita y `código`\n[enlace](https://x.y)');
  prueba('paraVoz quita # y viñetas', !/^#/m.test(v) && !/^\s*[-*]\s/m.test(v), JSON.stringify(v));
  prueba('paraVoz quita negritas y backticks', !/\*\*|`/.test(v), JSON.stringify(v));
  prueba('paraVoz deja el texto del enlace', v.includes('enlace') && !v.includes('https://'), JSON.stringify(v));
}
{
  prueba('null no rompe', limpiarCitas(null) === '');
  prueba('doble espacio colapsado', limpiarCitas('a  b') === 'a b');
  prueba('espacio antes de coma se limpia', limpiarCitas('texto [x/y#1] , sigue') === 'texto, sigue',
    JSON.stringify(limpiarCitas('texto [x/y#1] , sigue')));
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);
