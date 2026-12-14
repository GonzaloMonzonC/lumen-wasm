// Banco de la banca de frases de espera: variedad, BM25 y culturas.
// node _t_frases.mjs
import { crearSelector, BANCA, puntuarBM25 } from '../demo/voz/frases.js';

let ok = 0, mal = 0;
const prueba = (n, cond, extra = '') => { if (cond) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

console.log('— jerga interna: fuera «trozos» —');
{
  const todo = Object.values(BANCA).flat().map((f) => f.t.toLowerCase());
  prueba('ninguna frase dice «trozos»', !todo.some((t) => t.includes('trozo')), todo.filter((t) => t.includes('trozo')).join(' | '));
  prueba('ninguna dice «chunk», «prompt» ni «contexto»', !todo.some((t) => /chunk|prompt|contexto|rag/.test(t)));
}

console.log('— variedad: 20 seguidos sin repetir —');
{
  const sel = crearSelector();
  const dichas = [];
  for (let i = 0; i < 20; i++) dichas.push(sel.siguiente('DOCS', '¿qué es el digest?'));
  const distintas = new Set(dichas).size;
  prueba('al menos 10 frases distintas en 20', distintas >= 10, distintas + ' distintas');
  let seguida = 0;
  for (let i = 1; i < dichas.length; i++) if (dichas[i] === dichas[i - 1]) seguida++;
  prueba('nunca la misma dos veces seguidas', seguida === 0, seguida + ' repeticiones seguidas');
  const enBanca = BANCA.DOCS.filter((f) => !f.cult).length;
  prueba('usa TODA la banca antes de reciclar (' + enBanca + ' frases)', distintas >= enBanca, distintas + ' de ' + enBanca);
}

console.log('— banca amplia: LARGO es la que mas se oye —');
{
  const sel = crearSelector();
  const largo = [];
  for (let i = 0; i < 12; i++) largo.push(sel.siguiente('LARGO', '¿qué es el digest?'));
  prueba('LARGO: 12 seguidos muy variados', new Set(largo).size >= 10, new Set(largo).size + ' distintas');
  let rep = 0;
  for (let i = 1; i < largo.length; i++) if (largo[i] === largo[i - 1]) rep++;
  prueba('LARGO: nunca dos seguidas', rep === 0, rep + ' repeticiones');

  const busca = [];
  for (let i = 0; i < 18; i++) busca.push(sel.siguiente('BUSCA', 'buscar'));
  prueba('BUSCA: agota 18 sin repetir', new Set(busca).size >= 17, new Set(busca).size + ' distintas');

  // de voz: nada larguisimo (se hace eterno esperando)
  const largas = Object.values(BANCA).flat().filter((f) => f.t.length > 90);
  prueba('ninguna frase pasa de 90 caracteres', largas.length === 0, largas.map((f) => f.t.length).join(','));
  const total = Object.values(BANCA).flat().length;
  prueba('la banca tiene al menos 70 frases', total >= 70, String(total));
  console.log('     (banca: ' + Object.entries(BANCA).map(([k, v]) => k + ' ' + v.length).join(' · ') + ')');
}

console.log('— BM25: primero la frase que pega con la pregunta —');
{
  const docs = BANCA.DOCS.map((f) => f.ej);
  const puntos = puntuarBM25(docs, '¿cuánto cuesta, qué precio tiene?');
  const mejor = BANCA.DOCS[puntos.indexOf(Math.max(...puntos))].t;
  prueba('preguntando por precio sale la de cifras', /cifra/i.test(mejor), mejor);

  const p2 = puntuarBM25(docs, 'no entiendo cómo funciona, explícamelo');
  const mejor2 = BANCA.DOCS[p2.indexOf(Math.max(...p2))].t;
  prueba('preguntando «cómo funciona» sale la de contarlo', /cuente|veo|resumo/i.test(mejor2), mejor2);

  const sel = crearSelector();
  // con la bolsa llena, la primera debe ser la que pega
  const primera = sel.siguiente('DOCS', '¿cuánto cuesta el producto, precio y dinero?');
  prueba('el selector respeta BM25 en la primera', /cifra/i.test(primera), primera);
}

console.log('— culturas: no se mezclan —');
{
  const sel = crearSelector(undefined, { cultura: 'mx' });
  const dichas = [];
  for (let i = 0; i < 12; i++) dichas.push(sel.siguiente('DOCS', 'qué es esto'));
  prueba('en mx no salen las de ar', !dichas.some((t) => /^Dale,/.test(t)), dichas.join(' · '));
  // se agota la bolsa entera (14 candidatas): así es determinista que aparezcan las mx
  for (let i = 0; i < BANCA.DOCS.filter((f) => !f.cult || f.cult === 'mx').length; i++) dichas.push(sel.siguiente('DOCS', 'qué es esto'));
  prueba('en mx aparecen las mexicanas al agotar la bolsa', dichas.some((t) => /quedó|^Va,/.test(t)),
    dichas.filter((t) => /quedó|^Va,/.test(t)).join(' · ') || 'ninguna');

  const selAr = crearSelector(undefined, { cultura: 'ar' });
  const dichasAr = [];
  for (let i = 0; i < 12; i++) dichasAr.push(selAr.siguiente('DOCS', 'qué es esto'));
  prueba('en ar no salen las de mx', !dichasAr.some((t) => /quedó|^Va,/.test(t)), dichasAr.join(' · '));

  const selEs = crearSelector(undefined, { cultura: 'es' });
  const dichasEs = [];
  for (let i = 0; i < 10; i++) dichasEs.push(selEs.siguiente('DOCS', 'qué es esto'));
  prueba('en es solo frases neutras', !dichasEs.some((t) => /quedó|^Va,|^Dale,/.test(t)), dichasEs.join(' · '));
}

console.log('— fases sin banca no rompen —');
{
  const sel = crearSelector();
  prueba('fase desconocida devuelve cadena vacía', sel.siguiente('NOEXISTE', 'x') === '');
  prueba('BUSCA tiene frases', sel.siguiente('BUSCA', 'buscar') !== '');
  prueba('LARGO tiene frases', sel.siguiente('LARGO', 'tarda') !== '');
  prueba('CHARLA tiene frases', sel.siguiente('CHARLA', 'qué opinas') !== '');
  // la clave: en charla NO se avisa de documentacion (era la queja)
  const charla = [];
  for (let i = 0; i < 6; i++) charla.push(sel.siguiente('CHARLA', 'qué opinas de esto'));
  prueba('CHARLA no habla de documentacion', !charla.some((t) => /document/i.test(t)), charla.join(' | '));
  prueba('CHARLA cambia de frase', new Set(charla).size >= 5, charla.join(' | '));
}

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
process.exit(mal ? 1 : 0);
