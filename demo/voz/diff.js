/* Diff de líneas por LCS (subsecuencia común más larga).
 *
 * El que había comparaba línea i con línea i: si la propuesta INSERTA una línea,
 * todas las siguientes salían como cambiadas y el diff se volvía ruido justo en el
 * caso más común. Con LCS solo sale lo que de verdad cambia.
 *
 * Coste: (n+1)·(m+1) enteros. Una rutina son ~150 líneas → 22.500 celdas, nada.
 * Módulo aparte para poder probarlo sin navegador (_t_diff.mjs).
 */

/** Devuelve [{tipo:'=',texto}|{tipo:'-',texto}|{tipo:'+',texto}] */
export function diffLineas(a, b) {
  const A = String(a == null ? '' : a).split('\n');
  const B = String(b == null ? '' : b).split('\n');
  const n = A.length, m = B.length;
  const W = m + 1;
  const L = new Uint32Array((n + 1) * W);           // L[i*W+j] = LCS(A[i:], B[j:])
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i * W + j] = A[i] === B[j]
        ? L[(i + 1) * W + j + 1] + 1
        : Math.max(L[(i + 1) * W + j], L[i * W + j + 1]);
    }
  }
  const ops = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { ops.push({ tipo: '=', texto: A[i] }); i++; j++; }
    else if (L[(i + 1) * W + j] >= L[i * W + j + 1]) { ops.push({ tipo: '-', texto: A[i] }); i++; }
    else { ops.push({ tipo: '+', texto: B[j] }); j++; }
  }
  while (i < n) ops.push({ tipo: '-', texto: A[i++] });
  while (j < m) ops.push({ tipo: '+', texto: B[j++] });
  return ops;
}

/** Cuenta sin recorrer el resultado a mano: {iguales, quitas, pones} */
export function cuentaDiff(ops) {
  const c = { iguales: 0, quitas: 0, pones: 0 };
  for (const o of ops) {
    if (o.tipo === '=') c.iguales++;
    else if (o.tipo === '-') c.quitas++;
    else c.pones++;
  }
  return c;
}

/** Recorta los tramos largos de líneas iguales, dejando `ctx` de contexto.
 *  Devuelve [{tipo:'…', cuantas:N}] en lugar de las líneas que no cambian. */
export function conContexto(ops, ctx = 1) {
  const out = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].tipo !== '=') { out.push(ops[i++]); continue; }
    let j = i;
    while (j < ops.length && ops[j].tipo === '=') j++;
    const tramo = j - i;                    // líneas iguales [i, j)
    const alPrincipio = i === 0, alFinal = j === ops.length;
    if (tramo <= ctx * 2 + 1 && !alPrincipio && !alFinal) {
      for (let k = i; k < j; k++) out.push(ops[k]);
    } else {
      const cab = alPrincipio ? 0 : ctx;
      const cola = alFinal ? 0 : ctx;
      for (let k = 0; k < cab; k++) out.push(ops[i + k]);
      const ocultas = tramo - cab - cola;
      if (ocultas > 0) out.push({ tipo: '…', cuantas: ocultas });
      for (let k = 0; k < cola; k++) out.push(ops[j - cola + k]);
    }
    i = j;
  }
  return out;
}
