# The module API

Everything `lumen_mlight_bg.wasm` exports, with the contract it **actually**
returns — not the one the name suggests. The examples on this page were run in a
browser against the `.wasm` in `demo/pkg/`.

[Español](03-api_ES.md)

## Compile and execute

| Function | Signature | What it does |
|---|---|---|
| `m_version` | `() -> string` | engine version (`0.1.0`) |
| `m_compile` | `(codigo: string) -> Uint8Array` | compiles M to bytecode; throws if it does not compile |
| `m_execute` | `(compilado, globals_json) -> string` | runs it and returns **the output** of the program |
| `m_execute_raw` | `(compilado, globals_json) -> string` | same, without the helpers of normal mode |
| `m_execute_ddp` | `(compilado, globals_json, ns_escribible) -> string` | runs it and returns **the writes** (see below) |
| `m_execute_routines` | `(compilado, globals_json, rutinas_json) -> string` | adds routines for `D ^RUTINA` |
| `m_execute_routines_out` | `(compilado, globals_json, rutinas_json) -> string` | same, also returning the output |
| `m_execute_async` | `(compilado, globals_json, rutinas_json, llm_cb?, user_cb?) -> Promise` | variant with callbacks for LLM and user |
| `m_execute_resume` | `(compilado, globals_json, state_json?) -> string` | resumes after injecting a response |

## The state: an array, not a map

`globals_json` is a **list of entries** with `ns`, `subs` and `value`:

```json
[{"ns": "Q", "subs": ["a"], "value": "7"}]
```

That is `^Q("a")=7`. A global without subscripts (`^a=1`) is `{"ns": "a", "subs": [], "value": 1}`.

Checked in the browser:

```js
const comp = wasm.m_compile('W "leido=",$G(^Q("a")),!');
wasm.m_execute(comp, '[{"ns":"Q","subs":["a"],"value":"7"}]');
// -> "leido=7"
```

If you pass an object `{...}` instead of a list, the engine answers
`Parse globals JSON: invalid type: map, expected a sequence`. It is the first
stumble for anyone using the API.

## `m_execute_ddp`: the writes, not the state

It returns an envelope with what the program **changed**:

```js
wasm.m_execute_ddp(wasm.m_compile('S ^a=1 S ^b=2'), "[]", "*");
// {"error":null,"ok":true,"output":"",
//  "writes":[{"ns":"a","subs":[],"value":1.0},
//            {"ns":"b","subs":[],"value":2.0}]}
```

| Field | What it is |
|---|---|
| `ok` | whether the execution finished well |
| `error` | the error, or `null` |
| `output` | what the program wrote (`W`) |
| `writes` | the globals that changed, ready to merge into your state |

That third argument (`"*"`) is the writable namespace: the engine does not allow
touching outside it. It is the same idea as the node's `--ro`, but per namespace.

## Yielding the turn: `llm:call` does not fail, it stays pending

```js
wasm.m_execute(wasm.m_compile('S ^r=$DEVICE("llm:call","di hola")'), "[]");
wasm.m_llm_pending();
// [[1,"deepseek","deepseek-v4-flash","di hola",""]]
```

A structured request arrives —`[id, proveedor, modelo, prompt, extra]`— and
**no exception at all**. The engine stops there, without network and without
knowing what model is behind it.

| Function | Signature | What it does |
|---|---|---|
| `m_llm_pending` | `() -> string` | the pending request, in JSON |
| `m_llm_inject` | `(id: number, resultado: string)` | hands it the response |
| `m_user_pending` | `() -> string` | the user input request |
| `m_user_inject` | `(id: bigint, respuesta: string)` | the response (careful: `bigint`) |

With that the host decides **which** model, with **which** key and **whether** it is
called. The wasm provides the logic; the page provides the network.

`m_execute_async(compilado, globals, rutinas, llm_cb, user_cb)` does that loop for
you: it calls `llm_cb(id, proveedor, modelo, prompt, system, globals)` and
`user_cb(id, pregunta)`, injects the responses and resumes to the end. It is the
short way to give a routine `$DEVICE("llm:call")` and/or `$DEVICE("user:ask")`; the
manual loop (`m_execute_resume` + `*_pending` + `*_inject`) is kept for when the
host wants to control each step —for example, a modal with several questions or
per-field widgets.

## Measured M-Light traps (wasm)

| expression | result | why it matters |
|---|---|---|
| `""=0` | **FALSE** | it is not classic MUMPS: an empty variable does not enter `I X=0` |
| `+""=0` | true | if the variable can be empty, use `I +X=0` or `I X=""` |
| `I X=0` with X undefined | false | `$G` on a nonexistent global returns `""`, not `0` |
| `F` with the body on the same line | **one single pass** | use a `D` block with `. ` |
| `[` operator (contains) | **MUNDEF** | use `$FIND` |
| `I`, `D`, `K` as variables | not allowed | always rename them |
| after a yield (`llm:call`, `user:ask`) | the **prologue** is re-executed | whatever is not in globals is lost |

The last one bites the most: if between `user:ask` and the continuation the routine
relies on a `NEW` variable, that variable is gone. Whatever has to survive the yield
goes in `^VOZ(...)` (or whatever global).

## Errors

`m_compile` and `m_execute*` throw runtime objects, not JavaScript `Error`:
`String(e)` gives the message, but **`e.message` may come back `undefined`**. If you
need to capture it, use `String(e)`, not `e.message`.
