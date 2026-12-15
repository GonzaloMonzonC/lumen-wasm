# La API del módulo

Todo lo que exporta `lumen_mlight_bg.wasm`, con el contrato que devuelve **de
verdad** — no el que parece por el nombre. Los ejemplos de esta página se
ejecutaron en un navegador contra el `.wasm` de `demo/pkg/`.

## Compilar y ejecutar

| Función | Firma | Qué hace |
|---|---|---|
| `m_version` | `() -> string` | versión del motor (`0.1.0`) |
| `m_compile` | `(codigo: string) -> Uint8Array` | compila M a bytecode; lanza si no compila |
| `m_execute` | `(compilado, globals_json) -> string` | ejecuta y devuelve **la salida** del programa |
| `m_execute_raw` | `(compilado, globals_json) -> string` | igual, sin las ayudas del modo normal |
| `m_execute_ddp` | `(compilado, globals_json, ns_escribible) -> string` | ejecuta y devuelve **las escrituras** (ver abajo) |
| `m_execute_routines` | `(compilado, globals_json, rutinas_json) -> string` | añade rutinas para `D ^RUTINA` |
| `m_execute_routines_out` | `(compilado, globals_json, rutinas_json) -> string` | igual, devolviendo también la salida |
| `m_execute_async` | `(compilado, globals_json, rutinas_json, llm_cb?, user_cb?) -> Promise` | variante con callbacks para LLM y usuario |
| `m_execute_resume` | `(compilado, globals_json, state_json?) -> string` | reanuda tras inyectar una respuesta |

## El estado: un array, no un mapa

`globals_json` es una **lista de entradas** con `ns`, `subs` y `value`:

```json
[{"ns": "Q", "subs": ["a"], "value": "7"}]
```

Eso es `^Q("a")=7`. Una global sin subíndices (`^a=1`) es `{"ns": "a", "subs": [], "value": 1}`.

Comprobado en el navegador:

```js
const comp = wasm.m_compile('W "leido=",$G(^Q("a")),!');
wasm.m_execute(comp, '[{"ns":"Q","subs":["a"],"value":"7"}]');
// -> "leido=7"
```

Si le pasas un objeto `{...}` en vez de una lista, el motor responde
`Parse globals JSON: invalid type: map, expected a sequence`. Es el primer
tropiezo de cualquiera que use la API.

## `m_execute_ddp`: las escrituras, no el estado

Devuelve un sobre con lo que el programa **cambió**:

```js
wasm.m_execute_ddp(wasm.m_compile('S ^a=1 S ^b=2'), "[]", "*");
// {"error":null,"ok":true,"output":"",
//  "writes":[{"ns":"a","subs":[],"value":1.0},
//            {"ns":"b","subs":[],"value":2.0}]}
```

| Campo | Qué es |
|---|---|
| `ok` | si la ejecución terminó bien |
| `error` | el error, o `null` |
| `output` | lo que el programa escribió (`W`) |
| `writes` | las globales que cambiaron, listas para fusionar en tu estado |

Ese tercer argumento (`"*"`) es el espacio de nombres escribible: el motor no
deja tocar fuera de ahí. Es la misma idea que el `--ro` del nodo, pero por
namespace.

## Ceder el turno: el `llm:call` no falla, se queda pendiente

```js
wasm.m_execute(wasm.m_compile('S ^r=$DEVICE("llm:call","di hola")'), "[]");
wasm.m_llm_pending();
// [[1,"deepseek","deepseek-v4-flash","di hola",""]]
```

Llega una petición estructurada —`[id, proveedor, modelo, prompt, extra]`— y
**ninguna excepción**. El motor se detiene ahí, sin red y sin saber qué modelo
hay detrás.

| Función | Firma | Qué hace |
|---|---|---|
| `m_llm_pending` | `() -> string` | la petición pendiente, en JSON |
| `m_llm_inject` | `(id: number, resultado: string)` | le entrega la respuesta |
| `m_user_pending` | `() -> string` | la petición de entrada de usuario |
| `m_user_inject` | `(id: bigint, respuesta: string)` | la respuesta (ojo: `bigint`) |

Con eso el host decide **qué** modelo, con **qué** clave y **si** se llama. El
wasm pone la lógica; la página pone la red.

`m_execute_async(compilado, globals, rutinas, llm_cb, user_cb)` hace ese bucle
por ti: llama a `llm_cb(id, proveedor, modelo, prompt, system, globals)` y a
`user_cb(id, pregunta)`, inyecta las respuestas y reanuda hasta el final. Es la
forma corta de dar a una rutina `$DEVICE("llm:call")` y/o
`$DEVICE("user:ask")`; el bucle manual (`m_execute_resume` + `*_pending` +
`*_inject`) se queda para cuando el host quiere controlar cada paso —por
ejemplo, un modal con varias preguntas o widgets por campo.

## Trampas medidas de M-Light (wasm)

| expresión | resultado | por qué importa |
|---|---|---|
| `""=0` | **FALSO** | no es MUMPS clásico: una variable vacía no entra en `I X=0` |
| `+""=0` | verdadero | si la variable puede estar vacía, usa `I +X=0` o `I X=""` |
| `I X=0` con X sin definir | falso | `$G` sobre una global inexistente devuelve `""`, no `0` |
| `F` con cuerpo en la misma línea | **una sola vuelta** | usa bloque `D` con `. ` |
| operador `[` (contiene) | **MUNDEF** | usa `$FIND` |
| `I`, `D`, `K` como variables | no valen | renombradas siempre |
| tras una cesión (`llm:call`, `user:ask`) | se re-ejecuta el **prólogo** | lo que no esté en globals se pierde |

La última es la que más muerde: si entre `user:ask` y la continuación la rutina
confía en una variable `NEW`, esa variable ya no está. Lo que tenga que
sobrevivir a la cesión va en `^VOZ(...)` (o en la global que sea).

## Errores

`m_compile` y `m_execute*` lanzan objetos del runtime, no `Error` de JavaScript:
`String(e)` da el mensaje, pero **`e.message` puede venir `undefined`**. Si
necesitas capturarlo, usa `String(e)` y no `e.message`.
