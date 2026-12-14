/* Saneado de HTML por LISTA BLANCA, para pintar dentro de la página (sin iframe).
 *
 * Por qué no un iframe: el iframe aísla muy bien, pero hereda CERO estilo — la tabla
 * del motor salía con otra tipografía, otro color y un borde distinto al resto de la
 * página, y además no podía crecer en alto sola.
 *
 * Por qué lista blanca y no lista negra: si mañana el modelo inventa una etiqueta que
 * no se me ha ocurrido, la lista blanca la deja fuera; la lista negra la dejaría pasar.
 *
 * Regla: se permite lo que sirve para una tabla o una lista. Todo lo demás se
 * DESENVUELVE (se queda el texto, se va la etiqueta). Lo peligroso se TIRA entero,
 * con su contenido (<script>, <style>, <svg>, formularios…).
 */

const PELIGROSAS = new Set([
  'script', 'style', 'link', 'meta', 'base', 'iframe', 'frame', 'frameset', 'object',
  'embed', 'applet', 'form', 'input', 'button', 'textarea', 'select', 'option', 'svg',
  'math', 'template', 'noscript', 'audio', 'video', 'source', 'track', 'canvas', 'map',
]);

const PERMITIDAS = new Set([
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'col', 'colgroup',
  'ul', 'ol', 'li', 'p', 'br', 'strong', 'em', 'b', 'i', 'code', 'pre',
  'h3', 'h4', 'h5', 'h6', 'blockquote', 'a',
  // div y span NO: sin atributos no pintan nada y ensucian el DOM; se desenvuelven
]);

/** Sanea `html` y devuelve una cadena segura para innerHTML. */
export function sanearHtml(html, doc = document) {
  const tpl = doc.createElement('template');
  tpl.innerHTML = String(html == null ? '' : html);
  const salida = doc.createElement('div');

  const caminar = (nodo, destino) => {
    for (const hijo of Array.from(nodo.childNodes)) {
      if (hijo.nodeType === 3) {                 // texto
        destino.appendChild(doc.createTextNode(hijo.nodeValue));
        continue;
      }
      if (hijo.nodeType !== 1) continue;         // comentarios, CDATA: fuera
      const tag = hijo.tagName.toLowerCase();
      if (PELIGROSAS.has(tag)) continue;         // fuera CON su contenido
      if (!PERMITIDAS.has(tag)) { caminar(hijo, destino); continue; }   // desenvuelve

      if (tag === 'a') {
        const href = String(hijo.getAttribute('href') || '').trim();
        if (!/^https?:\/\//i.test(href)) { caminar(hijo, destino); continue; }  // javascript:, data:
        const a = doc.createElement('a');
        a.setAttribute('href', href);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
        caminar(hijo, a);
        destino.appendChild(a);
        continue;
      }

      const el = doc.createElement(tag);
      if (tag === 'td' || tag === 'th') {        // los únicos atributos que valen
        for (const at of ['colspan', 'rowspan']) {
          const v = parseInt(hijo.getAttribute(at), 10);
          if (Number.isFinite(v) && v > 1) el.setAttribute(at, String(Math.min(v, 20)));
        }
      }
      caminar(hijo, el);
      destino.appendChild(el);
    }
  };

  caminar(tpl.content, salida);
  return salida.innerHTML;
}

/** ¿Queda algo que merezca la pena pintar? (si el modelo manda solo etiquetas, no) */
export function tieneContenido(htmlSeguro) {
  const limpio = String(htmlSeguro || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return limpio.length >= 12;
}
