// Banco del DIRECTOR de voz (puro: sin navegador, sin modelo).
// node _t_director.mjs
import { segmentar, paraElOido, prosodiaFrase, PAUSA, configurarDiccionario } from '../demo/voz/director.js';

let ok = 0, mal = 0;
const prueba = (n, cond, extra = '') => { if (cond) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

console.log('— texto para el OÍDO —');
{
  prueba('quita URLs', paraElOido('mira https://x.y/z?a=1 ahora') === 'mira ahora', paraElOido('mira https://x.y/z?a=1 ahora'));
  prueba('quita rutas de fichero', !/lumen-nodo/.test(paraElOido('está en lumen-nodo/src/digest.rs, claro')), paraElOido('está en lumen-nodo/src/digest.rs, claro'));
  prueba('M-Light se separa', /M Light/.test(paraElOido('M-Light corre en el navegador')), paraElOido('M-Light corre en el navegador'));
  prueba('PDB se deletrea', /P D B/.test(paraElOido('PDB es jerárquico')), paraElOido('PDB es jerárquico'));
  prueba('% en palabras', /por ciento/.test(paraElOido('baja un 12%')), paraElOido('baja un 12%'));
  prueba('flechas fuera', !/->/.test(paraElOido('ejecuta -> dibuja')), paraElOido('ejecuta -> dibuja'));
  prueba('rag:query en palabras', /la búsqueda/.test(paraElOido('llama a rag:query')), paraElOido('llama a rag:query'));
  prueba('no deja markdown', !/[*`#>]/.test(paraElOido('## Título **fuerte** `código`')), paraElOido('## Título **fuerte** `código`'));
}

console.log('— segmentación y pausas —');
{
  const b = segmentar('Primera frase. Segunda frase.\n\nOtro párrafo aquí.');
  prueba('dos párrafos → dos bloques', b.length === 2, String(b.length));
  prueba('el primero lleva 2 frases', b[0].frases.length === 2, JSON.stringify(b[0].frases));
  prueba('pausa de párrafo tras el primero', b[0].pausaMs === PAUSA.parrafo, String(b[0].pausaMs));
  prueba('no se pierde texto', b.map((x) => x.frases.join(' ')).join(' ').includes('Otro párrafo'), JSON.stringify(b.map((x) => x.frases)));
}
{
  const b = segmentar('## Un título\n\nY el texto.');
  prueba('el título es su propio bloque', b[0].tipo === 'titulo', b[0].tipo);
  prueba('el título pierde las almohadillas', !/#/.test(b[0].frases[0]), b[0].frases[0]);
  prueba('el título va más lento y grave', b[0].rate < 1 && b[0].pitch < 1, b[0].rate + ' / ' + b[0].pitch);
}
{
  const b = segmentar('- uno\n- dos\n- tres');
  prueba('cada punto de lista es un bloque', b.length === 3, String(b.length));
  prueba('las listas van algo más rápidas', b[0].rate > 1, String(b[0].rate));
  prueba('pausa corta entre puntos', b[0].pausaMs === PAUSA.lista, String(b[0].pausaMs));
}
{
  const b = segmentar('Una sola frase corta.');
  prueba('un bloque único no rompe', b.length === 1 && b[0].frases.length === 1);
  prueba('texto vacío → sin bloques', segmentar('').length === 0);
  prueba('null → sin bloques', segmentar(null).length === 0);
}
console.log('— diccionario de pronunciación —');
{
  configurarDiccionario({ PDB: 'P D B', RAG: 'rag', 'M-Light': 'M Light', 'llm:call': 'la llamada al modelo', LUMEN: 'Lumen' });
  prueba('PDB se deletrea', paraElOido('la PDB').includes('P D B'), paraElOido('la PDB'));
  prueba('RAG se dice como palabra', paraElOido('el RAG propio').includes('el rag'), paraElOido('el RAG propio'));
  prueba('M-Light ya no lleva guion', paraElOido('usa M-Light').includes('M Light'));
  prueba('llm:call se traduce', paraElOido('un llm:call').includes('la llamada al modelo'), paraElOido('un llm:call'));
  prueba('conserva la coma pegada', paraElOido('el RAG, y la PDB.').includes('rag, y la P D B.'), paraElOido('el RAG, y la PDB.'));
  prueba('respeta mayúsculas', paraElOido('un pdb en minúscula') === 'un pdb en minúscula', paraElOido('un pdb en minúscula'));
  prueba('lo que no está, no se toca', paraElOido('palabra normal').includes('palabra normal'));
  configurarDiccionario(null);
  prueba('sin diccionario no cambia nada', paraElOido('la PDB') === 'la P D B', paraElOido('la PDB'));
}

console.log('— unidades para el oído —');
{
  const u = (x) => paraElOido(x);
  prueba('ms -> milisegundos', u('tarda 5254 ms').includes('milisegundos'), u('tarda 5254 ms'));
  prueba('s -> segundos', u('espera 2 s').includes('segundos'));
  prueba('MB -> megas', u('pesa 4 MB').includes('megas'));
  prueba('GB -> gigas', u('1 GB').includes('gigas'));
  prueba('€ -> euros', u('cuesta 30 €').includes('euros'));
  prueba('decimal con coma', u('el 2.5 por ciento').includes('2,5'), u('el 2.5 por ciento'));
  prueba('M-Light se dice M Light', u('usa M-Light').includes('M Light'));
  prueba('etc. -> etcétera', u('PDB etc.').includes('etcétera'), u('PDB etc.'));
  prueba('p. ej. -> por ejemplo', u('p. ej. esto').includes('por ejemplo'), u('p. ej. esto'));
  prueba('nº -> número', u('el nº 3').includes('número'));
  prueba('km -> kilómetros', u('3 km').includes('kilómetros'));
  prueba('no toca palabras normales', u('esto es mss y sms') === 'esto es mss y sms', u('esto es mss y sms'));
}

console.log('— citas « »: otra voz —');
{
  const b = segmentar('El faro es «un nodo público donde los demás se registran». Y eso permite saltar el NAT.');
  prueba('la cita sale como bloque aparte', b.some((x) => x.tipo === 'cita'), b.map((x) => x.tipo).join(','));
  const cita = b.find((x) => x.tipo === 'cita');
  prueba('la cita va marcada con voz propia', cita && cita.voz === 'cita', cita && cita.voz);
  prueba('las comillas NO se dicen', cita && !/[«»]/.test(cita.frases.join(' ')), cita && cita.frases.join(' '));
  prueba('la cita va más grave que el párrafo', cita && cita.pitch < 1, cita && String(cita.pitch));
  prueba('el texto de fuera se conserva', b.filter((x) => x.voz === 'principal').map((x) => x.frases.join(' ')).join(' ').includes('El faro es'));
  const sin = segmentar('Un texto sin citas.');
  prueba('sin citas no hay bloque de cita', !sin.some((x) => x.tipo === 'cita'));
}

console.log('— prosodia por frase —');
{
  const bl = { rate: 1, pitch: 1 };
  prueba('la primera frase entra más lenta', prosodiaFrase(bl, 0).rate < bl.rate, String(prosodiaFrase(bl, 0).rate));
  prueba('el resto a ritmo normal', prosodiaFrase(bl, 1).rate === 1, String(prosodiaFrase(bl, 1).rate));
}
console.log('— un texto REAL de la demo —');
{
  const real = 'El digest recalculable es la segunda pieza del diseño de reconvergencia, con código en lumen-nodo/src/digest.rs. Existe para detectar que dos réplicas materializaron distinto.\n\nCada nodo recalcula su estado desde los hechos y publica el digest.';
  const b = segmentar(paraElOido(real));
  prueba('el texto real sale en 2 bloques y 3 frases', b.length === 2 && b.reduce((s, x) => s + x.frases.length, 0) === 3,
    b.length + ' bloques · ' + b.reduce((s, x) => s + x.frases.length, 0) + ' frases');
  prueba('no queda ninguna ruta en lo que se va a decir', !/digest\.rs/.test(b.map((x) => x.frases.join(' ')).join(' ')),
    b.map((x) => x.frases[0]).join(' | ').slice(0, 80));
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);
