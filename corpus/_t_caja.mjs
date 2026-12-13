// ¿$TR y $ZCVT existen en M-Light? ¿Y comparar sin distinguir caja?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

const R = [
  ['$TR a mayusculas', 'T N X S X=$TR("tono","abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ") S ^T("o")=X Q'],
  ['$ZCVT U', 'T N X S X=$ZCVT("tono","U") S ^T("o")=X Q'],
  ['$ZCONVERT U', 'T N X S X=$ZCONVERT("tono","U") S ^T("o")=X Q'],
  ['$TR borra', 'T N X S X=$TR("Tono: neutral","Tono:") S ^T("o")=X Q'],
];
for (const [n, rut] of R) {
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), JSON.stringify([]), JSON.stringify({ T: rut }), null, null));
  const o = (r.globals || []).find((x) => x.ns === 'T' && x.subs?.[0] === 'o');
  console.log(n.padEnd(20) + ' -> ' + JSON.stringify(o ? o.value : null) + (r.error ? '  ERROR: ' + r.error : ''));
}
