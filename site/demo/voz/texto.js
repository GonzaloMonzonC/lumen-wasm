/* Limpieza del texto que llega del modelo antes de pintarlo y de pronunciarlo.
 *
 * El prompt numera los trozos con su id interno («— [architecture/faq-evaluadores#0]»)
 * y el modelo copia esa cita tal cual: en pantalla pasa, pero al SPEAK se lee
 * «architecture barra faq evaluadores almohadilla cero». Medido el 14-dic en la demo.
 *
 * Y aunque se le pida prosa, a veces escribe etiquetas de apartado («Qué es. El digest
 * es…»): leído en voz alta suena a robot. Aquí se quitan las de estructura.
 */

/** Quita las citas de trozo del tipo [slug/del/doc#3]. Devuelve el texto limpio. */
export function limpiarCitas(t) {
  if (t == null) return '';
  return String(t)
    .replace(/\[\s*[^\]\s#]{1,120}#\d{1,3}\s*\]/g, '')   // [ruta/doc#12]
    .replace(/\[\s*(?:docs?|fuente|ref)\s*:\s*[^\]]{1,120}\]/gi, '')  // [doc: ...]
    .replace(/[ \t]{2,}/g, ' ')                          // huecos que deja al quitar
    .replace(/[ \t]+([.,;:])/g, '$1')
    .replace(/\.\s*\./g, '.')
    .trim();
}

/* Etiquetas de apartado que el modelo mete como título y no se dicen.
   («En resumen:» NO entra: eso sí es habla natural.) */
const ETIQUETAS = /(^|[.!?]\s+)(?:qué es|cómo funciona|para qué sirve|qué límites tiene|límites|ventajas|desventajas|características|requisitos|conclusión)\s*[:.]\s+/gi;

/** Quita las etiquetas de apartado («Qué es. …» → «…»). */
export function sinEtiquetas(t) {
  if (t == null) return '';
  return String(t).replace(ETIQUETAS, (_m, sep) => sep || '');
}

/** Lo que se PINTA: sin citas internas y sin etiquetas de apartado. */
export function limpiarTodo(t) {
  return sinEtiquetas(limpiarCitas(t));
}

/** Para la voz: además quita markdown que se leería raro (**, __, `, #, >, viñetas). */
export function paraVoz(t) {
  return limpiarTodo(t)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|\s)[*_]([^*_]+)[*_](?=\s|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
