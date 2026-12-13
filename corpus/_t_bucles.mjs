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

await prueba('F 1:1:3        ', `T N I,X S X="" F I=1:1:3 S X=X_I S ^T("out")=X Q`);
await prueba('F 1:1:3 con W    ', `T N I,X S X="" F I=1:1:3 S X=X_I W I,! S ^T("out")=X Q`);
await prueba('F 1,2,3 (lista)  ', `T N I,X S X="" F I=1,2,3 S X=X_I S ^T("out")=X Q`);
await prueba('F con Q postcond  ', `T N I,X S X="" F I=1:1 Q:I>3  S X=X_I S ^T("out")=X Q`);
await prueba('F sobre $L       ', `T N I,X,Y S X="",Y="a/b/c" F I=1:1:$L(Y,"/") S X=X_$P(Y,"/",I) S ^T("out")=X Q`);
await prueba('F anidado        ', `T N I,J,X S X="" F I=1:1:2 F J=1:1:2 S X=X_I_J S ^T("out")=X Q`);
