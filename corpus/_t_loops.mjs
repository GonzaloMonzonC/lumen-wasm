import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/npm/';
const w = readFileSync(RAIZ + 'pkg/lumen_mlight_bg.wasm');

const pruebas = {
  'F simple': 'T F I=1:1:3 W I,!',
  'F con Q postcond': 'T F I=1:1:5 Q:I>3  W I,!',
  'F anidado': 'T F I=1:1:2 F J=1:1:2 W I_"-"_J,!',
  'F sobre $L': 'T S R="a"_$C(10)_"b"_$C(10)_"c" F I=1:1:$L(R,$C(10)) W $P(R,$C(10),I),!',
  'F con S y Q': 'T S R="a"_$C(10)_"b",V="" F I=1:1:$L(R,$C(10)) S L=$P(R,$C(10),I) I L="b" Q  S V=V_L',
  'D etiqueta local': 'T S X=1 D B W "fin",! Q\nB W "en B",! Q',
  'G ^rutina': 'T S X=1 G ^OTRA',
  '$P y [$FIND': 'T S V="|a|b|" I V["|a|" W "contiene",!  I \'V["|c|" W "no contiene",!',
};

for (const [nom, cuerpo] of Object.entries(pruebas)) {
  const m = await import(pathToFileURL(RAIZ + 'pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: w });
  try {
    const r = m.m_execute_routines(m.m_compile('D ^T'), '[]',
      JSON.stringify({ T: cuerpo, OTRA: 'OTRA W "en OTRA",!' }));
    const s = String(r);
    console.log(nom.padEnd(20), '->', JSON.stringify(s.slice(0, 60)));
  } catch (e) {
    console.log(nom.padEnd(20), '-> ERROR:', String(e).slice(0, 70));
  }
}
