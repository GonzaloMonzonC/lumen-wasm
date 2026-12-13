/* Banca de frases de ESPERA (lo que se dice mientras el motor piensa).
 *
 * Dos problemas que resuelve:
 *  1) jerga interna: «ya tengo los trozos» no dice nada a quien escucha — se habla de
 *     datos, información, «ya veo»;
 *  2) repetición: con 2 frases y un random, sale la misma cada dos por tres.
 *
 * El selector combina:
 *  · BOLSA BARAJADA: no repite ninguna hasta haberlas dicho todas;
 *  · BM25 contra la pregunta: entre las que quedan, sale antes la que se parece a lo
 *    que se está preguntando (si preguntas por dinero, «ya tengo las cifras»);
 *  · CULTURA: cada frase puede marcar para qué variantes vale (es / mx / ar).
 *
 * No inventa fuentes: la banca es curada, y el BM25 solo ordena dentro de ella.
 */

const CULTURAS = ['es', 'mx', 'ar'];

/** t: lo que se dice · ej: ejemplo de pregunta donde pega (para BM25) · cult: variantes */
const BANCA = {
  BUSCA: [
    { t: 'Buscando en la documentación…', ej: 'buscar en la documentación del motor' },
    { t: 'Voy a mirar los documentos…', ej: 'mirar los documentos y los papeles' },
    { t: 'Déjame que busque…', ej: 'déjame buscar la información' },
    { t: 'Un segundo, que lo miro…', ej: 'un segundo mientras lo miro' },
    { t: 'A ver qué encuentro…', ej: 'a ver qué encuentro en la documentación' },
  ],
  DOCS: [
    { t: 'Ya tengo los datos.', ej: 'datos cifras números del documento' },
    { t: 'Ya tengo la información.', ej: 'información datos del documento' },
    { t: 'Ya veo, déjame que te lo cuente.', ej: 'cómo funciona qué es explicar' },
    { t: 'Vale, ya lo tengo.', ej: 'vale ya lo tengo listo' },
    { t: 'Lo tengo, te lo resumo.', ej: 'resumen resumir en corto' },
    { t: 'Ya lo he visto, dame un momento.', ej: 'lo he visto en la documentación' },
    { t: 'Sí, eso está documentado: te lo cuento.', ej: 'está documentado sí existe' },
    { t: 'Perfecto, ya lo tengo aquí.', ej: 'aquí está lo que buscabas' },
    { t: 'Bien, ya lo veo claro.', ej: 'claro entender explicar' },
    { t: 'Ya tengo las cifras.', ej: 'cifras números cuánto cuesta precio dinero' },
    { t: 'Ya está, un segundo.', ej: 'ya está listo' },
    { t: '¡Ya lo tengo!', ej: 'encontrado lo tengo' },
    { t: 'Ya quedó, te lo digo.', ej: 'listo terminado', cult: 'mx' },
    { t: 'Va, ya lo tengo.', ej: 'va listo', cult: 'mx' },
    { t: 'Dale, ya lo tengo.', ej: 'dale listo', cult: 'ar' },
    { t: 'Ya está, te lo cuento.', ej: 'ya está listo', cult: 'ar' },
  ],
  /* CHARLA: pregunta que NO va del dominio y sin trozos. Aquí no se avisa de nada
     (el chip ya lo dice): solo se hace tiempo con naturalidad. */
  CHARLA: [
    { t: 'Ya veo…', ej: 'charla conversación opinión' },
    { t: 'A ver, te digo…', ej: 'charla opinión decir' },
    { t: 'Pues mira…', ej: 'charla opinión mirar' },
    { t: 'Ah, pues…', ej: 'charla sorpresa opinión' },
    { t: 'Vale, te cuento…', ej: 'charla contar' },
    { t: 'Mmm, déjame pensar…', ej: 'charla pensar opinión' },
    { t: 'Va, a ver qué te digo…', ej: 'charla decir', cult: 'mx' },
    { t: 'Y bueno, che…', ej: 'charla decir', cult: 'ar' },
  ],
  SINDOC: [
    { t: 'Eso no está en la documentación; te lo contesto por mi cuenta.', ej: 'no está documentado no aparece' },
    { t: 'No lo tengo documentado, pero te digo lo que sé.', ej: 'no documentado no sé' },
    { t: 'Esto no viene en los documentos: te respondo con lo mío.', ej: 'no viene en los documentos' },
    { t: 'No lo he encontrado escrito; te contesto igual.', ej: 'no encontrado escrito' },
  ],
  REINTENTO: [
    { t: 'El modelo se ha liado; lo intento otra vez más corto.', ej: 'liado repetir corto' },
    { t: 'Voy a repetirlo más directo.', ej: 'repetir directo' },
    { t: 'Me lo ha devuelto mal; lo pruebo de nuevo.', ej: 'mal devuelto probar' },
  ],
  LARGO: [
    { t: 'El nodo está tardando un poco; sigo esperando…', ej: 'tarda lento esperar' },
    { t: 'Esto tarda un poco más de lo normal, no se ha colgado…', ej: 'tarda más lento colgado' },
    { t: 'Dame un segundo más, que está pensando…', ej: 'pensando segundo esperar' },
  ],
};

/* ── utilidades ─────────────────────────────────────────────────────────── */

const normaliza = (s) => String(s || '').toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9ñ ]+/g, ' ');

const tokens = (s) => normaliza(s).split(/\s+/).filter((w) => w.length > 2);

/* BM25 mínimo (k1=1.2, b=0.75) de UNA pregunta contra las «frases-ejemplo» de la banca.
   Es lo que decide el orden: entre las frases que quedan en la bolsa, primero la que
   comparte vocabulario con lo que se está preguntando. */
function puntuarBM25(docs, consulta) {
  const q = [...new Set(tokens(consulta))];
  const N = docs.length || 1;
  if (!q.length) return docs.map(() => 0);
  const tf = docs.map((d) => {
    const t = tokens(d);
    const m = new Map();
    for (const w of t) m.set(w, (m.get(w) || 0) + 1);
    return { m, len: t.length };
  });
  const avg = tf.reduce((s, d) => s + d.len, 0) / N || 1;
  const k1 = 1.2, b = 0.75;
  const idf = new Map();
  for (const w of q) {
    const df = tf.filter((d) => d.m.has(w)).length;
    idf.set(w, Math.log(1 + (N - df + 0.5) / (df + 0.5)));
  }
  return tf.map((d) => {
    let s = 0;
    for (const w of q) {
      const f = d.m.get(w) || 0;
      if (!f) continue;
      s += idf.get(w) * (f * (k1 + 1)) / (f + k1 * (1 - b + b * (d.len / avg)));
    }
    return s;
  });
}

function barajar(a) {
  const c = a.slice();
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

/** Selector con estado: bolsa por fase+cultura, sin repetir hasta agotar. */
export function crearSelector(banca = BANCA, opciones = {}) {
  const estado = new Map();          // clave -> { bolsa: [indices], ultima: texto }
  let cultura = CULTURAS.includes(opciones.cultura) ? opciones.cultura : 'es';

  const candidatas = (fase) => {
    const lista = banca[fase] || [];
    // una frase sin 'cult' vale para todas; con 'cult', solo para la suya
    const filtradas = lista.filter((f) => !f.cult || f.cult === cultura);
    return filtradas.length ? filtradas : lista;
  };

  return {
    setCultura(c) { if (CULTURAS.includes(c)) { cultura = c; estado.clear(); } },
    getCultura: () => cultura,
    /** Devuelve la frase que toca para esta fase, teniendo en cuenta la pregunta. */
    siguiente(fase, pregunta = '') {
      const cands = candidatas(fase);
      if (!cands.length) return '';
      const clave = fase + '|' + cultura;
      let e = estado.get(clave);
      if (!e || !e.bolsa.length) {
        e = { bolsa: barajar(cands.map((_, i) => i)), ultima: (e && e.ultima) || '' };
        estado.set(clave, e);
      }
      // ordena lo que queda por parecido con la pregunta (estable: empates conservan
      // el orden barajado, así sigue habiendo variedad)
      const puntos = puntuarBM25(e.bolsa.map((i) => cands[i].ej || cands[i].t), pregunta);
      const orden = e.bolsa.map((i, k) => ({ i, p: puntos[k], k }))
        .sort((a, b) => (b.p - a.p) || (a.k - b.k))
        .map((x) => x.i);
      // nunca la misma dos veces seguidas, aunque el azar la ponga primera
      if (orden.length > 1 && cands[orden[0]].t === e.ultima) orden.push(orden.shift());
      const idx = orden[0];
      e.bolsa = e.bolsa.filter((i) => i !== idx);
      e.ultima = cands[idx].t;
      return cands[idx].t;
    },
    /** Solo para pruebas/inspección. */
    banca: () => banca,
  };
}

export { BANCA, puntuarBM25, CULTURAS };
