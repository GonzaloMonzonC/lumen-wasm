// Banco del diff de la rutina (G5). Sin navegador y sin modelo: puro texto.
// node _t_diff.mjs
import { readFileSync } from 'fs';
import { diffLineas, cuentaDiff, conContexto } from '../demo/voz/diff.js';

let ok = 0, mal = 0;
const prueba = (nombre, cond, extra = '') => {
  if (cond) { ok++; console.log('  ok   ' + nombre); }
  else { mal++; console.log('  MAL  ' + nombre + (extra ? ' · ' + extra : '')); }
};

console.log('— casos basicos —');
{
  const ops = diffLineas('a\nb\nc', 'a\nb\nc');
  prueba('iguales: 0 cambios', ops.every((o) => o.tipo === '='), JSON.stringify(cuentaDiff(ops)));
}
{
  const ops = diffLineas('a\nb\nc', 'a\nX\nc');
  const c = cuentaDiff(ops);
  prueba('una linea modificada: 1 quita + 1 pone', c.quitas === 1 && c.pones === 1, JSON.stringify(c));
}
{
  // ESTE es el caso que el diff viejo hacia mal: insertar arriba desplazaba todo
  const ops = diffLineas('VOZ ;x\na\nb\nc', 'VOZ ;x\nNUEVA\na\nb\nc');
  const c = cuentaDiff(ops);
  prueba('insertar una linea: 1 pone y 0 quitas', c.pones === 1 && c.quitas === 0, JSON.stringify(c));
}
{
  const ops = diffLineas('a\nb\nc', 'a\nb');
  const c = cuentaDiff(ops);
  prueba('borrar la ultima: 1 quita y 0 pone', c.quitas === 1 && c.pones === 0, JSON.stringify(c));
}
{
  const ops = diffLineas('', 'a');
  prueba('desde vacio', cuentaDiff(ops).pones === 1);
}

console.log('— contexto (no enseñar 150 lineas iguales) —');
{
  const antes = Array.from({ length: 60 }, (_, i) => 'L' + i).join('\n');
  const despues = antes.replace('L30', 'CAMBIADA');
  const ctx = conContexto(diffLineas(antes, despues), 1);
  const cambios = ctx.filter((o) => o.tipo === '-' || o.tipo === '+').length;
  const ocultos = ctx.filter((o) => o.tipo === '…');
  prueba('solo 2 lineas de cambio visibles', cambios === 2, String(cambios));
  prueba('los tramos iguales se recogen en "…"', ocultos.length === 2, String(ocultos.length));
  // invariante: lo que se ve + lo que se oculta = TODAS las lineas iguales (59: 60 menos la cambiada)
  const igualesTotales = cuentaDiff(diffLineas(antes, despues)).iguales;
  const vistos = ctx.filter((o) => o.tipo === '=').length;
  prueba('vistos + ocultos = iguales totales (' + igualesTotales + ')',
    vistos + ocultos.reduce((s, o) => s + o.cuantas, 0) === igualesTotales,
    'vistos ' + vistos + ' + ocultos ' + ocultos.reduce((s, o) => s + o.cuantas, 0));
}

console.log('— la rutina de verdad —');
{
  const voz = readFileSync('../demo/voz/voz.m', 'utf8');
  prueba('rutina contra si misma: sin cambios', cuentaDiff(diffLineas(voz, voz)).quitas === 0);
  // el cambio tipico del asistente: añadir una linea en medio
  const lineas = voz.split('\n');
  lineas.splice(60, 0, ' ; linea nueva del asistente');
  const c = cuentaDiff(diffLineas(voz, lineas.join('\n')));
  prueba('añadir 1 linea a voz.m: 1 pone y 0 quitas (el viejo contaba ' + (lineas.length - 60) + ')',
    c.pones === 1 && c.quitas === 0, JSON.stringify(c));
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);
