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
 * Regla de estilo: frases CORTAS (se dicen por voz), sin jerga y con algo de carácter.
 * LARGO es la que más se oye (salta a los 7 s de CADA respuesta): por eso es la más
 * larga en número y en gracias — «el nodo está tardando» a la tercera vez cansa.
 */

const CULTURAS = ['es', 'mx', 'ar'];

/** t: lo que se dice · ej: ejemplo de pregunta donde pega (para BM25) · cult: variantes */
const BANCA = {
  BUSCA: [
    { t: 'Voy a mirar los papeles…', ej: 'mirar los documentos y los papeles' },
    { t: 'Abriendo el índice…', ej: 'índice buscar documentación' },
    { t: 'Dame un segundo, que busco…', ej: 'buscar información documentación' },
    { t: 'A ver qué hay escrito de esto…', ej: 'escrito documentación qué hay' },
    { t: 'Voy a comprobar que no me lo invento…', ej: 'comprobar inventar cierto' },
    { t: 'Un momento, que hojeo…', ej: 'hojear documentos leer' },
    { t: 'Pregunto a los documentos…', ej: 'preguntar documentos buscar' },
    { t: 'Mirando debajo de las piedras…', ej: 'buscar a fondo encontrar' },
    { t: 'Consultando el archivo…', ej: 'archivo documentos consultar' },
    { t: 'Voy a ver qué dicen los documentos…', ej: 'documentos dicen buscar' },
    { t: 'Paso las páginas…', ej: 'páginas leer documento' },
    { t: 'Buscando sin inventar, que es la gracia…', ej: 'inventar buscar cierto' },
    { t: 'A ver si está escrito o me lo tengo que pensar…', ej: 'escrito pensar documentación' },
    { t: 'Rastreando la documentación…', ej: 'buscar documentación rastrear' },
    { t: 'Ya vuelvo, que estoy leyendo…', ej: 'leer documentos volver' },
    { t: 'Un segundo, que voy al índice…', ej: 'índice buscar' },
    { t: 'Voy a mirarlo bien, no de memoria…', ej: 'mirar memoria comprobar documentación' },
    { t: 'Déjame ver qué está documentado…', ej: 'documentado ver comprobar' },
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
    { t: 'Aparece, y bien claro.', ej: 'aparece claro documento' },
    { t: 'Está escrito, y con detalle.', ej: 'escrito detalle documentación' },
    { t: 'Encontrado. Te lo cuento.', ej: 'encontrado contar' },
    { t: 'Aquí está: dame un segundo.', ej: 'aquí está' },
    { t: 'Ya lo tengo delante.', ej: 'delante tengo' },
    { t: 'Lo tengo fresco.', ej: 'fresco tengo' },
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
    { t: 'Interesante…', ej: 'charla interés curiosidad' },
    { t: 'Buena esa…', ej: 'charla gracia ocurrencia' },
    { t: 'A ver cómo te lo digo…', ej: 'charla explicar decir' },
    { t: 'Pues yo diría…', ej: 'charla opinión decir' },
    { t: 'Va, a ver qué te digo…', ej: 'charla decir', cult: 'mx' },
    { t: 'Y bueno, che…', ej: 'charla decir', cult: 'ar' },
  ],
  SINDOC: [
    { t: 'Eso no está en la documentación; te lo contesto por mi cuenta.', ej: 'no está documentado no aparece' },
    { t: 'No lo tengo documentado, pero te digo lo que sé.', ej: 'no documentado no sé' },
    { t: 'Esto no viene en los documentos: te respondo con lo mío.', ej: 'no viene en los documentos' },
    { t: 'No lo he encontrado escrito; te contesto igual.', ej: 'no encontrado escrito' },
    { t: 'De esto no hay papel: te lo digo de memoria.', ej: 'no hay papel memoria' },
    { t: 'No aparece en la documentación; te doy mi versión.', ej: 'no aparece versión' },
  ],
  REINTENTO: [
    { t: 'El modelo se ha liado; lo intento otra vez más corto.', ej: 'liado repetir corto' },
    { t: 'Voy a repetirlo más directo.', ej: 'repetir directo' },
    { t: 'Me lo ha devuelto mal; lo pruebo de nuevo.', ej: 'mal devuelto probar' },
    { t: 'Se ha enredado; le doy otra vuelta.', ej: 'enredado otra vuelta' },
    { t: 'Voy a preguntarlo de otra forma.', ej: 'otra forma preguntar' },
  ],
  /* LARGO: la que más se oye (7 s en CADA respuesta). Aquí el carácter importa.
     Nada de quejarse del nodo: se puede tardar con gracia. */
  LARGO: [
    { t: 'Sigue pensando; yo no me he ido.', ej: 'tarda esperar pensando' },
    { t: 'Va lento, pero va.', ej: 'lento tarda' },
    { t: 'Está masticando la respuesta…', ej: 'pensando tarda respuesta' },
    { t: 'Paciencia: la máquina es pequeña y la pregunta es grande.', ej: 'tarda paciencia máquina' },
    { t: 'Todavía nada; sigo con la oreja puesta.', ej: 'tarda esperar' },
    { t: 'El nodo cuenta despacio, pero cuenta.', ej: 'nodo tarda lento' },
    { t: 'Tarda, pero no se ha dormido.', ej: 'tarda colgado' },
    { t: 'Esto va con calma, como todo lo que se piensa bien.', ej: 'calma pensar bien' },
    { t: 'Un poco más; ya casi.', ej: 'tarda casi' },
    { t: 'Sigo aquí, con paciencia de máquina.', ej: 'esperar paciencia máquina' },
    { t: 'La respuesta viene en burro, pero viene.', ej: 'tarda lento viene' },
    { t: 'Espera, que se está cociendo.', ej: 'espera cociendo tarda' },
    { t: 'Prefiero tardar a inventarme algo.', ej: 'tardar inventar' },
    { t: 'Tarda porque lo está mirando de verdad.', ej: 'tarda mirar verdad' },
    { t: 'Aguanta, que esto tiene miga.', ej: 'aguanta miga complicado' },
    { t: 'Ya llega; va a su ritmo.', ej: 'llega ritmo' },
    { t: 'Está pensando despacio, que es como se piensa.', ej: 'pensar despacio' },
    { t: 'Nada todavía… pero el nodo respira.', ej: 'tarda vivo nodo' },
    { t: 'Dame otro segundo, que no quiero contestarte a medias.', ej: 'segundo medias esperar' },
    { t: 'Que no cunda el pánico: sigue trabajando.', ej: 'tarda trabajando' },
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
