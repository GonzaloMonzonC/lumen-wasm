import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
async function prueba(nombre, rutina, globals = []) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), JSON.stringify(globals), JSON.stringify({ T: rutina }), null, null));
  const out = (r.globals || []).find((x) => x.subs?.[0] === 'out')?.value;
  console.log(nombre, '->', JSON.stringify(out), r.error ? '(' + r.error + ')' : '');
}

// 1) bloques D anidados
await prueba('D anidado  ', [
  'T ;',
  ' N I,J,X',
  ' S X=""',
  ' F I=1:1:2 D',
  ' . F J=1:1:2 D',
  ' . . S X=X_I_J',
  ' S ^T("out")=X Q',
].join('\n'));

// 2) $FIND y $PIECE para partir por "|"
await prueba('$F y $P   ', `T N X S X=$F("a[b]c","[")_"/"_$P("uno|dos|tres","|",2) S ^T("out")=X Q`);

// 3) recorrer la lista de slugs y comprobar cual aparece en R
await prueba('cruzar    ', [
  'T ;',
  ' N FS,R,H,K,ALG,USADO',
  ' S FS=$G(^VOZ("slugs")),R=$G(^VOZ("r")),ALG=0,USADO=""',
  ' F K=1:1:$L(FS,"|") D',
  ' . S H=$P(FS,"|",K)',
  ' . I $F(R,H) S ALG=1,USADO=USADO_H_" "',
  ' S ^T("out")=ALG_"|"_USADO Q',
].join('\n'), [
  { ns: 'VOZ', subs: ['slugs'], value: 'protocol/digest-recalculable|adr/adr-006-faro-foro' },
  { ns: 'VOZ', subs: ['r'], value: '— [adr/adr-006-faro-foro#1] (s=1.2) texto ... — [otro/doc#0] (s=0.9)' },
]);
