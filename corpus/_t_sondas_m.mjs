// Sondas para saber qué construcción rompe la selección de turnos
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

const casos = [
  ['dos S en una linea', 'T N A,B S A=1 S B=2 S ^T("o")=A_"/"_B Q'],
  ['S condicional tras coma', 'T N A,B S A=1,B=2 S:A=1 B=9 S ^T("o")=A_"/"_B Q'],
  ['subindice anidado', 'T N A S A(0)=0 S A(0)=A(0)+1 S A(A(0))="x" S ^T("o")=A(1) Q'],
  ['F con S multiple', 'T N I,X S X="" F I=1:1:3 S X=X_I S ^T("o")=X Q'],
  ['dos comandos tras F', 'T N I,X S X="" F I=1:1:3 D . S X=X_I S ^T("o")=$G(X) Q'],
  ['y en bloque', 'T N I,X S X="" F I=1:1:3 D . S X=X_I . S:X="" X="vacio" S ^T("o")=X Q'],
];
for (const [n, rut] of casos) {
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), JSON.stringify([]), JSON.stringify({ T: rut }), null, null));
  const o = (r.globals || []).find((x) => x.ns === 'T' && x.subs?.[0] === 'o');
  console.log(n.padEnd(24) + ' -> ' + JSON.stringify(o ? o.value : null) + (r.error ? ' ERROR: ' + r.error : ''));
}
