/* Limpieza del texto que llega del modelo antes de pintarlo y de pronunciarlo.
 *
 * El prompt numera los trozos con su id interno («— [architecture/faq-evaluadores#0]»)
 * y el modelo copia esa cita tal cual: en pantalla pasa, pero al SPEAK se lee
 * «architecture barra faq evaluadores almohadilla cero». Medido el 14-dic en la demo.
 *
 * Y aunque se le pida prosa, a veces escribe etiquetas de apartado («Qué es. El digest
 * es…»): leído en voz alta suena a robot. Aquí se quitan las de estructura.
 */

/* FIRMA DEL NODO: el motor añade al final del texto «— modelo: deepseek-flash · 5254 ms
   (llamada 1003 ms · pacing 0 ms · PDB 795 ms)». En pantalla sobra y leído por la voz es
   un desastre. Es un dato del nodo, no de la respuesta: fuera.
   Sin expresiones regulares a propósito: los escapes se rompen al pasar por el shell. */
export function sinFirma(t) {
  const s = String(t == null ? "" : t);
  const bajo = s.toLowerCase();
  let i = bajo.lastIndexOf("modelo:");
  while (i >= 0) {
    let j = i - 1;
    while (j >= 0 && (s[j] === " " || s[j] === String.fromCharCode(9))) j--;
    const raya = j >= 0 && (s[j] === "—" || s[j] === "–" || s[j] === "-");
    const cola = s.slice(Math.max(0, j));
    if (raya && / ms/.test(cola)) return s.slice(0, Math.max(0, j)).trimEnd();
    i = i > 0 ? bajo.lastIndexOf("modelo:", i - 1) : -1;
  }
  return s.trimEnd();
}

/** Quita las citas de trozo del tipo [slug/del/doc#3]. Devuelve el texto limpio. */
export function limpiarCitas(t) {
  if (t == null) return '';
  return String(t)
    .replace(/\[\s*[^\]\s#]{1,120}#\d{1,3}\s*\]/g, '')   // [ruta/doc#12]
    .replace(/\[\s*(?:docs?|fuente|ref)\s*:\s*[^\]]{1,120}\]/gi, '')  // [doc: ...]
    // El sintetizador (Aura-2) se queda muy pausado en «(» y en «»»: en el texto que se
    // dice se quitan los signos y se deja el contenido.
    .replace(/[()]/g, ' ')                              // Aura-2 se queda pausado en (
    .split('[').join(' ').split(']').join(' ')           // y en los corchetes
    .split('«').join(' ').split('»').join(' ').split('“').join(' ').split('”').join(' ')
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
  return sinEtiquetas(limpiarCitas(sinFirma(t)));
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
    // tras quitar corchetes, un enlace markdown deja la URL suelta: fuera (no se lee)
    .split(' ').filter((w) => !w.startsWith('http')).join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
