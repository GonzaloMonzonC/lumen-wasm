import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';
const G = [
  { ns: 'VOZ', subs: ['nt'], value: '4' },
  { ns: 'VOZ', subs: ['turno', '1', 'u'], value: 'pregunta uno' },
  { ns: 'VOZ', subs: ['turno', '2', 'u'], value: 'pregunta dos' },
  { ns: 'VOZ', subs: ['turno', '3', 'u'], value: 'pregunta tres' },
  { ns: 'VOZ', subs: ['turno', '4', 'u'], value: 'pregunta cuatro' },
];

const R1 = [
  'T ;',
  ' N X',
  ' S X=$G(^VOZ("nt"))',
  ' S ^T("out")="["_X_"]" Q',
].join('\n');

const R2 = [
  'T ;',
  ' N H,HH,I2,NT',
  ' S NT=+$G(^VOZ("nt")),H=""',
  ' S I2=NT-3 S:I2<1 I2=1',
  ' F HH=I2:1:NT D',
  ' . S H=H_$G(^VOZ("turno",HH,"u"))_"/"',
  ' S ^T("out")=H Q',
].join('\n');

for (const [nombre, rutina] of [['nt', R1], ['bloque D con NT', R2]]) {
  const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
  await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });
  const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^T'), JSON.stringify(G), JSON.stringify({ T: rutina }), null, null));
  const out = (r.globals || []).find((x) => x.subs?.[0] === 'out')?.value;
  console.log(nombre, '->', JSON.stringify(out), r.error ? '(' + r.error + ')' : '');
}
