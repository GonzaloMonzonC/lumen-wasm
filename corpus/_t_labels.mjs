import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/';
const w = readFileSync(RAIZ + 'pkg/lumen_mlight_bg.wasm');

const pruebas = {
  'bucle con 2 etiquetas': 'T S X=1\nB S X=X+1 I X<3 G B\n W "x=",X,!\n Q',
  'bucle + FIN aparte': 'T S X=1,I=0\nB S I=I+1 I I>2 G FIN\n W "i=",I,!\n G B\nFIN W "fin",!\n Q',
  'etiqueta con $C(10)': 'T S R="a"_$C(10)_"b",R2="",I=0\nB S I=I+1 I I>$L(R,$C(10)) G FIN\n S R2=R2_$P(R,$C(10),I)\n G B\nFIN W "r2=",R2,!\n Q',
  'etiqueta condicional I..G': 'T S X=1\n S:X=2 Y=9\nB W "x=",X,!\n Q',
};

for (const [nom, cuerpo] of Object.entries(pruebas)) {
  const m = await import(pathToFileURL(RAIZ + 'pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: w });
  try {
    const r = m.m_execute_routines(m.m_compile('D ^T'), '[]', JSON.stringify({ T: cuerpo }));
    console.log(nom.padEnd(26), '->', JSON.stringify(String(r)).slice(0, 70));
  } catch (e) {
    console.log(nom.padEnd(26), '-> EXCEPCION:', String(e).slice(0, 80));
  }
}
