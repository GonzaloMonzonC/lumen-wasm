# En el navegador: la consola y el device que cede

La [demo](demo/index.html) es una consola M real: escribes una línea, el motor la
compila y la ejecuta, y devuelve las globals como JSON.

## Cómo funciona por dentro

```js
import * as wasm from "./pkg/lumen_mlight.js";
await wasm.default();                       // instancia el módulo

const compilado = wasm.m_compile(codigo);   // M -> bytecode (Uint8Array)
const salida    = wasm.m_execute(compilado, JSON.stringify(estado));
                                            // ejecuta y devuelve la salida
const sobre     = wasm.m_execute_ddp(compilado, JSON.stringify(estado), "*");
                                            // ...o el sobre con las escrituras
```

`m_compile` separa compilar de ejecutar. Eso permite compilar una rutina **una
vez** (o traerla ya compilada) y ejecutarla muchas, que es lo que hace la consola
con `^%GL` y `^%SS` al arrancar.

## El detalle que hace esto interesante: el motor CEDE

Un `$DEVICE("llm:call",…)` dentro de una rutina no puede resolver dentro del
wasm: no hay red. En vez de fallar, el motor **se suspende y devuelve el control**:

```
m_execute(...)      → "" (nada: el motor se detuvo) y sin excepción
m_llm_pending()     → la petición, estructurada:
                      [[1,"deepseek","deepseek-v4-flash","di hola",""]]
   ...la página hace el fetch al LLM que ella quiera...
m_llm_inject(id, respuesta)
m_execute_resume(...) → sigue donde se quedó, ya con la respuesta
```

## El bucle que hay que escribir (y sus cinco trampas)

Ceder el turno no es una llamada: es un **bucle**. El `resume` devuelve un sobre
con `state` y `yielded`, y hay que arrastrar el estado y volver a entrar hasta que
el motor no pida nada:

```js
let r = JSON.parse(m_execute_resume(compilado, globalsJSON, estado));
for (let it = 0; it < 30; it++) {
  if (r.error) break;
  globalsJSON = JSON.stringify(r.globals);   // 1) volcar ANTES de mirar yielded
  estado = r.state;
  if (!r.yielded) break;
  const jobs = JSON.parse(m_llm_pending());
  if (!jobs.length) { r = JSON.parse(m_execute_resume(compilado, globalsJSON, estado)); continue; }
  for (const [id, , , prompt] of jobs) {
    const texto = await tuFuncionQueLlamaAlModelo(prompt);
    m_llm_inject(id, texto ? "1^" + texto : "1^NADA");   // 2) el formato
  }
  r = JSON.parse(m_execute_resume(compilado, globalsJSON, estado));
}
```

| Trampa | Qué pasa si se ignora |
|---|---|
| **Volcar `globals` antes de mirar `yielded`** | se restauran las globals viejas y **se pierden todas las escrituras** de esa vuelta |
| **El formato es `"1^" + texto`** | sin el `1^`, M recibe basura; y si no hubo respuesta hay que inyectar `"1^NADA"`, no cadena vacía |
| **`state` hay que devolverlo tal cual** | si no se pasa, el motor reejecuta desde el principio (o falla) |
| **Tope de iteraciones** | un yield que nadie resuelve cuelga la página en bucle infinito |
| **`m_llm_pending()` vacía la cola** | pedirla dos veces en la misma vuelta **pierde el job**: se pide una vez y se guarda |
| **Reanudar sobre un módulo ya usado** | con `estado=""` el motor reproduce el estado final de la vez anterior en vez de ejecutar: cada ejecución nueva necesita instancia nueva (~11 ms) |
| **Distinguir «el modelo respondió» de «se cayó»** | una caída disfrazada de respuesta es peor que un fallo declarado: cuenta las llamadas, los fallbacks y el modo sin red por separado |

Ese último punto es una decisión de producto, no de código: la regla debe seguir
funcionando **sin** LLM, y la página tiene que decir si respondió el modelo, si
cayó, o si se apagó a propósito.

Lo mismo con la entrada del usuario (`m_user_pending` / `m_user_inject`). Eso
convierte al navegador en el **host**: el wasm pone la lógica, la página pone la
red, la clave y el modelo. El motor nunca necesita red, ni credenciales, ni
permiso de nada.

Es la misma idea que en el nodo, donde el device LLM también cede el turno para
no bloquear: allí lo reanuda el servidor, aquí lo reanuda el JavaScript.

## La consola, en la práctica

| Escribes | Qué pasa |
|---|---|
| `W "hola",!` | escribe en la salida |
| `S ^a=1 W ^a,!` | crea una global y la lee |
| `CD ^NS` | cambia de espacio de nombres |
| `D ^%GL` | lista las globals con su tamaño |
| `D ^%SS` | estado del motor |

Las globals persisten **en la página** (se pasan al motor en cada ejecución y se
recuperan al terminar). No hay base de datos en disco: si quieres persistencia,
la pones tú — `localStorage`, IndexedDB, o un `POST` a donde quieras.

## RAG en el navegador: funciona, pero sin índice

`rag:query` **está en el wasm y responde**. El corpus es una global por trozo:

```m
S ^RAG("doc","adr/adr-001#0","texto")="…"
```

y en JS basta pasarlas como globals:

```js
const globals = docs.map(d => ({ns:"RAG", subs:["doc", d.id, "texto"], value: d.x}));
wasm.m_execute(wasm.m_compile('W $DEVICE("rag:query","mi pregunta",,6,,0),!'), JSON.stringify(globals));
// → "— [adr/adr-001#0] (s=1.42) …"
```

**Lo que no hay es índice.** `rag:index:build` en wasm devuelve:

```
sin LMDB: el índice no tiene dónde vivir
```

Porque el índice vive en LMDB y eso necesita disco. Consecuencia: en el navegador
`rag:query` **recorre el corpus** y puntúa con BM25. Para el corpus de esta web
(123 documentos, 728 trozos) eso es **más rápido que montar un índice**. Con
30.000 trozos la diferencia es de **283×** (medido en el nodo: 5,5 ms con índice
frente a 1.548 ms sin él), y ahí sí hace falta el nodo.

La demo está en [`/demo/rag/`](demo/rag/index.html) y el corpus se genera con
`tools/corpus_rag.py` desde `lumen-protocol/docs`.

## Voicebot: el motor decide, la página habla

La [demo del voicebot](demo/voz/index.html) es el patrón completo con micrófono y
voz del navegador:

```
micrófono (host) → texto → rutina M → ¿regla? → llm:call (cede el turno)
                              → host llama al modelo → resume → texto
                              → speechSynthesis (host)
```

La rutina M es la de la página y se puede editar. Dos detalles que enseña:

- **La regla gana**: si la pregunta es de precio, contesta la regla y **no se
  llama al modelo**. El modelo es el recurso, no el dueño de la decisión.
- **Sin modelo se declara**: el device devuelve `"1^NADA"` y la rutina lo trata
  como «sin respuesta» → «No puedo responder a eso sin un modelo». Lo que **no**
  hace es inventar.

En el nodo nativo la misma idea usa `audio:rec` → STT → `llm:call` →
`audio:say` + `audio:play` (espeak/aplay/arecord). En wasm esos devices no
existen —necesitan el sistema—, y por eso allí el micrófono y la voz los pone el
navegador.

### Dos motores de voz (y por qué se conservan los dos)

La demo deja elegir, y recuerda la elección:

| motor | qué usa | para qué sirve |
|---|---|---|
| **ecosistema (mp3)** | `POST cadences.app/api/tts` → mp3 reproducible | calidad y **sin corte en el arranque**; necesita red |
| **navegador (sin red)** | `speechSynthesis` | **0 peticiones de audio**: es el camino que sobrevive en un fork del repo sin la infraestructura del ecosistema |
| silencio | — | probar el motor sin audio |

El del navegador tiene un defecto que **no se puede arreglar desde el código**: se
come ~0,5 s del arranque de la primera locución y no expone el búfer. Se mitiga
anteponiendo una muletilla corta («Mira, …») para que lo cortado sea relleno, y
calentando el sintetizador con una frase a volumen casi cero. Con el mp3 el
problema desaparece porque manda el reproductor, no el sintetizador.
