// Flujo de varios pasos: llm -> pregunta al usuario -> llm -> respuesta final
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/';

const RUTINA = `FLUJO ; 4 pasos: pregunta, llm, pregunta, llm (como el medico)
 N E,X,A
 S E=$DEVICE("user:ask","¿Para quién es la respuesta? (principiante o experto)")
 S X=$DEVICE("llm:call","Habla a un "_E_". Pregunta: como funciona el digest")
 S A=$DEVICE("user:ask","¿Quieres un ejemplo? (si o no)")
 S X=$DEVICE("llm:call","A un "_E_", con ejemplo="_A_". Pregunta: como funciona el digest")
 S ^VOZ("out")=X,^VOZ("via")="flujo-4-pasos",^VOZ("tono")="neutral"
 Q`;

const m = await import(pathToFileURL(RAIZ + 'npm/pkg/lumen_mlight.js').href + '?n=' + Math.random());
await m.default({ module_or_path: readFileSync(RAIZ + 'npm/pkg/lumen_mlight_bg.wasm') });

const prompts = [], preguntas = [];
const llm = async (a, b, c, prompt) => { prompts.push(String(prompt)); return 'TONO: neutral' + String.fromCharCode(10) + 'respuesta hecha a medida'; };
const usuario = async (id, pregunta) => { preguntas.push(String(pregunta)); return 'principiante'; };

const r = JSON.parse(await m.m_execute_async(m.m_compile('D ^FLUJO'), JSON.stringify([]),
  JSON.stringify({ FLUJO: RUTINA }), llm, usuario));
const g = r.globals || [];
const v = (k) => (g.find((x) => x.ns === 'VOZ' && x.subs?.[0] === k) || {}).value ?? '';
console.log('error:', r.error || 'ninguno');
console.log('preguntas al usuario:', preguntas.length, JSON.stringify(preguntas));
console.log('llamadas al modelo:', prompts.length);
console.log('el prompt lleva la respuesta del usuario:', prompts.some((x) => x.includes('principiante')) ? 'SI' : 'NO');
console.log('prompt enviado:', JSON.stringify(String(prompts[0] || '').slice(0, 90)));
console.log('out:', JSON.stringify(String(v('out')).slice(0, 50)), '| via:', JSON.stringify(v('via')));
