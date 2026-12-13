import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
async function inst() {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  return m;
}

const G = [
  { ns: 'VOZ', subs: ['turno', '1', 'u'], value: 'pregunta uno' },
  { ns: 'VOZ', subs: ['turno', '2', 'u'], value: 'pregunta dos' },
];

async function prueba(nombre, rutina) {
  const m = await inst();
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), JSON.stringify(G), JSON.stringify({ T: rutina }), null, null));
  const out = (r.globals || []).find((x) => x.subs?.[0] === 'out')?.value;
  console.log(nombre, '->', JSON.stringify(out), r.error ? '(' + r.error + ')' : '');
}

// 1) subindice literal
await prueba('literal   ', `T N X S X=$G(^VOZ("turno",1,"u")) S ^T("out")=X Q`);
// 2) subindice con variable
await prueba('variable  ', `T N X,I S I=2 S X=$G(^VOZ("turno",I,"u")) S ^T("out")=X Q`);
// 3) bucle F con subindice variable
await prueba('bucle F   ', `T N X,I,H S H="" F I=1:1:2 S H=H_$G(^VOZ("turno",I,"u"))_"/" S ^T("out")=H Q`);
// 4) los globals llegan? (listar)
await prueba('existe?   ', `T N X S X=$G(^VOZ("turno",1,"u"))_$G(^VOZ("turno",2,"u")) S ^T("out")=X Q`);
await prueba('nt        ', `T N X S X=$G(^VOZ("nt")) S ^T("out")="["_X_"]" Q`);
await prueba('bloque D  ', "T ;
 N H,HH
 S H=\"\"
 F HH=1:1:2 D
 . S H=H_$G(^VOZ(\"turno\",HH,\"u\"))
 S ^T(\"out\")=H Q");
