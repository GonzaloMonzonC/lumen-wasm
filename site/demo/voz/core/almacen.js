/* Almacén JSON: la única dependencia de estado persistente del núcleo.
 * En la página se le pasa `localStorage`; en pruebas, `almacenDeMemoria()`.
 * Nunca lanza: un almacén lleno o bloqueado no debe tumbar una conversación. */

export function crearAlmacen(storage) {
  const leer = (clave, defecto = null) => {
    try {
      const v = JSON.parse(storage.getItem(clave) || 'null');
      return v == null ? defecto : v;
    } catch { return defecto; }
  };
  const escribir = (clave, valor) => {
    try { storage.setItem(clave, JSON.stringify(valor)); return true; } catch { return false; }
  };
  const borrar = (clave) => { try { storage.removeItem(clave); } catch { /* nada */ } };
  const leerTexto = (clave, defecto = '') => {
    try { const v = storage.getItem(clave); return v == null ? defecto : v; } catch { return defecto; }
  };
  const escribirTexto = (clave, valor) => {
    try { storage.setItem(clave, String(valor)); return true; } catch { return false; }
  };
  return { leer, escribir, borrar, leerTexto, escribirTexto };
}

/* Mismo interfaz que localStorage, en memoria. Para Node y para pruebas. */
export function almacenDeMemoria(datos = {}) {
  const m = new Map(Object.entries(datos).map(([k, v]) => [k, String(v)]));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: (k) => { m.delete(k); },
    clear: () => m.clear(),
    key: (i) => Array.from(m.keys())[i] ?? null,
    get length() { return m.size; },
  };
}
