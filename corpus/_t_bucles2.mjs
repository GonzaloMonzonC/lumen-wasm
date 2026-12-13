import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
async function inst() {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  return m;
}
async function prueba(nombre, rutina) {
  const m = await inst();
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), '[]', JSON.stringify({ T: rutina }), null, null));
  const out = (r.globals || []).find((x) => x.subs?.[0] === 'out')?.value;
  console.log(nombre, '->', JSON.stringify(out), r.error ? '(' + r.error + ')' : '');
}

// 1) F con etiqueta de cuerpo (el idioma clásico)
await prueba('F ... D CUERPO  ', [
  'T ;',
  ' N I,X',
  ' S X=""',
  ' F I=1:1:3 D CUERPO',
  ' S ^T("out")=X Q',
  'CUERPO S X=X_I Q',
].join('\n'));

// 2) F con bloque indentado (D sin argumento)
await prueba('F ... D + lineas ', [
  'T ;',
  ' N I,X',
  ' S X=""',
  ' F I=1:1:3 D',
  ' . S X=X_I',
  ' S ^T("out")=X Q',
].join('\n'));

// 3) bucle por Q con incremento manual (sin FOR)
await prueba('control por Q    ', [
  'T ;',
  ' N I,X',
  ' S X="",I=0',
  'B S I=I+1',
  ' I I>3 S ^T("out")=X Q',
  ' S X=X_I',
  ' G B',
].join('\n'));

// 4) F con varias sentencias en la linea
await prueba('F varias frases  ', 'T N I,X S X="" F I=1:1:3 S X=X_I S Y=I S ^T("out")=X Q');
