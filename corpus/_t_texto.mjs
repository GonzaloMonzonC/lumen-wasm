// Banco de la limpieza de texto (lo que se pinta y lo que se pronuncia).
// node _t_texto.mjs
import { limpiarCitas, limpiarTodo, sinEtiquetas, paraVoz } from '../demo/voz/texto.js';

let ok = 0, mal = 0;
const prueba = (n, cond, extra = '') => { if (cond) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

// el caso REAL medido en produccion (14-dic)
const real = 'Cero: el software es MIT, sin suscripción, ni precio por token, ni por usuario — lo único que cuesta es la máquina donde corre (binario de ~4 MB) [architecture/faq-evaluadores#0].';
{
  const l = limpiarCitas(real);
  prueba('quita la cita del trozo', !/#0\]/.test(l) && !/architecture/.test(l), l.slice(0, 80));
  prueba('no se come el texto de al lado', l.includes('binario de ~4 MB'), l.slice(-60));
  prueba('cierra bien la frase y conserva el paréntesis en pantalla', /MB\)\.$/.test(l), JSON.stringify(l.slice(-24)));
}
{
  // POLITICA (14-dic): en PANTALLA se conservan; solo se quitan para el OIDO (paraVoz).
  prueba('en pantalla se conservan los corchetes',
    limpiarCitas('el formato [datos:x] sigue') === 'el formato [datos:x] sigue',
    JSON.stringify(limpiarCitas('el formato [datos:x] sigue')));
  prueba('para el oido se quitan los corchetes',
    paraVoz('el formato [datos:x] sigue').replace(/\s+/g, ' ') === 'el formato datos:x sigue',
    JSON.stringify(paraVoz('el formato [datos:x] sigue')));
  prueba('un [texto] normal sigue igual en pantalla', limpiarCitas('mira [esto] aquí') === 'mira [esto] aquí');
  prueba('y pierde los corchetes para el oído',
    paraVoz('mira [esto] aquí').replace(/\s+/g, ' ') === 'mira esto aquí',
    JSON.stringify(paraVoz('mira [esto] aquí')));
}
{
  const v = paraVoz('## Título\n- punto uno **fuerte**\n> cita y `código`\n[enlace](https://x.y)');
  prueba('paraVoz quita # y viñetas', !/^#/m.test(v) && !/^\s*[-*]\s/m.test(v), JSON.stringify(v));
  prueba('paraVoz quita negritas y backticks', !/\*\*|`/.test(v), JSON.stringify(v));
  prueba('paraVoz deja el texto del enlace y NO la URL', v.includes('enlace') && !v.includes('http'), JSON.stringify(v));
}
{
  prueba('null no rompe', limpiarCitas(null) === '');
  prueba('doble espacio colapsado', limpiarCitas('a  b') === 'a b');
  prueba('espacio antes de coma se limpia', limpiarCitas('texto [x/y#1] , sigue') === 'texto, sigue',
    JSON.stringify(limpiarCitas('texto [x/y#1] , sigue')));
}

// el caso real del hilo tecnico (14-dic): el modelo empieza con la etiqueta del apartado
{
  const real = 'Qué es. El digest recalculable es la segunda pieza del diseno. Cómo funciona. Cada nodo recalcula su estado.';
  const l = sinEtiquetas(real);
  prueba('quita «Qué es.» del principio', !/^Qué es\./.test(l), l.slice(0, 40));
  prueba('quita «Cómo funciona.» de en medio', !/Cómo funciona\./.test(l), l.slice(0, 80));
  prueba('no se come el texto', l.includes('El digest recalculable') && l.includes('Cada nodo recalcula'));
  prueba('«En resumen:» se respeta',
    sinEtiquetas('Mucho texto. En resumen: cero coste.') === 'Mucho texto. En resumen: cero coste.');
  prueba('limpiarTodo hace las dos cosas', limpiarTodo('Qué es. Algo [a/b#2].') === 'Algo.',
    JSON.stringify(limpiarTodo('Qué es. Algo [a/b#2].')));
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);
