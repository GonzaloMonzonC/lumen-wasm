/* Utilidades mínimas del núcleo. Sin DOM, sin estado. */

export const NL = String.fromCharCode(10);

/* Palabras de un texto: minúsculas, sin tildes, solo [a-z0-9]. La usan el
 * anti-eco, pidenIntro y esGenerica: si se cambia aquí, cambian los tres. */
export function palabras(t) {
  return String(t || '').toLowerCase().normalize('NFD')
    .split('').filter((c) => { const n = c.codePointAt(0); return n < 0x300 || n > 0x36f; })
    .join('').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
}

/* Reloj inyectable (por si un proyecto quiere congelarlo en pruebas). */
export const ahora = (reloj = null) => (reloj ? reloj() : performance.now());
