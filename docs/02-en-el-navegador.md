# In the browser: the console and the device that yields

The [demo](demo/index.html) is a real M console: you type a line, the engine compiles
it and runs it, and it returns the globals as JSON.

[Español](02-en-el-navegador_ES.md)

## How it works inside

```js
import * as wasm from "./pkg/lumen_mlight.js";
await wasm.default();                       // instancia el módulo

const compilado = wasm.m_compile(codigo);   // M -> bytecode (Uint8Array)
const salida    = wasm.m_execute(compilado, JSON.stringify(estado));
                                            // ejecuta y devuelve la salida
const sobre     = wasm.m_execute_ddp(compilado, JSON.stringify(estado), "*");
                                            // ...o el sobre con las escrituras
```

`m_compile` separates compiling from executing. That makes it possible to compile a
routine **once** (or bring it already compiled) and run it many times, which is what
the console does with `^%GL` and `^%SS` at startup.

## The detail that makes this interesting: the engine YIELDS

A `$DEVICE("llm:call",…)` inside a routine cannot resolve inside wasm: there is no
network. Instead of failing, the engine **suspends and returns control**:

```
m_execute(...)      → "" (nada: el motor se detuvo) y sin excepción
m_llm_pending()     → la petición, estructurada:
                      [[1,"deepseek","deepseek-v4-flash","di hola",""]]
   ...la página hace el fetch al LLM que ella quiera...
m_llm_inject(id, respuesta)
m_execute_resume(...) → sigue donde se quedó, ya con la respuesta
```

## The loop you have to write (and its five traps)

Yielding the turn is not a call: it is a **loop**. The `resume` returns an envelope
with `state` and `yielded`, and you have to carry the state and re-enter until the
engine asks for nothing:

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

| Trap | What happens if you ignore it |
|---|---|
| **Dump `globals` before looking at `yielded`** | the old globals are restored and **all the writes** of that round are lost |
| **The format is `"1^" + text`** | without the `1^`, M receives garbage; and if there was no response you must inject `"1^NADA"`, not an empty string |
| **`state` has to be given back as is** | if you do not pass it, the engine re-executes from the start (or fails) |
| **Iteration cap** | a yield nobody resolves hangs the page in an infinite loop |
| **`m_llm_pending()` empties the queue** | asking twice in the same round **loses the job**: ask once and store it |
| **Resuming on an already used module** | with `estado=""` the engine replays the final state of the previous run instead of executing: each new execution needs a new instance (~11 ms; re-measured 2027-01-02: **7.2 ms** median, node v22, WebAssembly.compile + initSync) |
| **Telling "the model answered" from "it went down"** | a failure disguised as an answer is worse than a declared failure: count the calls, the fallbacks and the no-network mode separately |

That last point is a product decision, not a code one: the rule must keep working
**without** an LLM, and the page has to say whether the model answered, whether it
went down, or whether it was switched off on purpose.

The same goes for user input (`m_user_pending` / `m_user_inject`). That turns the
browser into the **host**: the wasm provides the logic, the page provides the
network, the key and the model. The engine never needs network, credentials or
permission for anything.

It is the same idea as on the node, where the LLM device also yields the turn so as
not to block: there the server resumes it, here JavaScript resumes it.

## The console, in practice

| You type | What happens |
|---|---|
| `W "hola",!` | writes to the output |
| `S ^a=1 W ^a,!` | creates a global and reads it |
| `CD ^NS` | changes namespace |
| `D ^%GL` | lists the globals with their size |
| `D ^%SS` | engine status |

The globals persist **in the page** (they are passed to the engine on each execution
and retrieved at the end). There is no database on disk: if you want persistence, you
put it in yourself — `localStorage`, IndexedDB, or a `POST` wherever you like.

## RAG in the browser: it works, but without an index

`rag:query` **is in the wasm and answers**. The corpus is one global per chunk:

```m
S ^RAG("doc","adr/adr-001#0","texto")="…"
```

and in JS it is enough to pass them as globals:

```js
const globals = docs.map(d => ({ns:"RAG", subs:["doc", d.id, "texto"], value: d.x}));
wasm.m_execute(wasm.m_compile('W $DEVICE("rag:query","mi pregunta",,6,,0),!'), JSON.stringify(globals));
// → "— [adr/adr-001#0] (s=1.42) …"
```

**What there is not is an index.** `rag:index:build` in wasm returns:

```
sin LMDB: el índice no tiene dónde vivir
```

Because the index lives in LMDB and that needs disk. Consequence: in the browser
`rag:query` **walks the corpus** and scores with BM25. For this website's corpus
(116 documents, 739 chunks) that is **faster than building an index**. With 30,000
chunks the difference is **283×** (measured on the node, Dec 2026: 5.5 ms with index
versus 1,548 ms without it). Re-measured on L13 on 2027-01-02 with 20,010 chunks:
**2.4 ms vs 145.5 ms = 61×** (3-pass median). There the node is needed.

The demo is at [`/demo/rag/`](demo/rag/index.html) and the corpus is generated with
`tools/corpus_rag.py` from `lumen-protocol/docs`.

## Voicebot: the engine decides, the page speaks

The [voicebot demo](demo/voz/index.html) is the complete pattern with the browser's
microphone and voice:

```
micrófono (host) → texto → rutina M → ¿regla? → llm:call (cede el turno)
                              → host llama al modelo → resume → texto
                              → speechSynthesis (host)
```

The M routine is the page's and can be edited. Two details it teaches:

- **The rule wins**: if the question is about price, the rule answers and **the model
  is not called**. The model is the resource, not the owner of the decision.
- **Without a model it declares**: the device returns `"1^NADA"` and the routine treats
  it as «no answer» → «I cannot answer that without a model». What it does **not** do
  is make things up.

On the native node the same idea uses `audio:rec` → STT → `llm:call` → `audio:say` +
`audio:play` (espeak/aplay/arecord). In wasm those devices do not exist —they need the
system— and that is why there the browser provides the microphone and the voice.

## Profiles: the routine is the profile

The voice demo brings **seven factory routines** in `demo/voz/rutinas/`, and a
dropdown loads them into the editor (group **De fábrica**), next to the ones you
save (group **Tuyos**, in `localStorage`). They are **invented characters** and each
one brings its **algorithm** (not just its tone):

| id | who they are (invented) | algorithm |
|---|---|---|
| `explica` | neutral, the factory one | base: rag k=8, re-rank by state, date/HEADER, 1 `llm:call` |
| `vera` | Vera Lloret, purchasing auditor | **2nd critical round**: a 2nd `llm:call` reviews the answer against the chunks, removes what is unsupported and says «no consta» if evidence is missing |
| `aurelio` | Aurelio Samper, architect with 20 years | every statement with its source; **answers in an HTML table** (statement \| source) |
| `candela` | Candela Ríos, technology journalist | **always short** (ignores the length) + literal quote with date |
| `damian` | Damián Puga, workshop foreman | no jargon: translates every acronym; **HTML table** (acronym \| what it is) |
| `rita` | Rita Sandoval, CTO of a rival startup | **2nd adversarial search** (3 chunks with failure vocabulary), `aviso` chip, **HTML table** (against \| quote) |
| `nacho` | Nacho Beltrán, a boat's chief engineer | **form** `user:ask form:` before answering; saves the data in a note |

What each profile does at algorithm level travels in `rutinas/index.json` (field
`algoritmo`) and is shown on the page with the **`+`** button next to the profile
dropdown.

The important thing: **a profile is not a parameter, it is an M file**. The host knows
nothing about profiles: it takes `rutinas/<id>.m` and puts it in the editor. Each
routine decides on its own how many times it calls the model, whether it returns HTML,
or whether it asks.

The benches: `corpus/_t_rutinas.mjs` is the common contract (they compile, write
`^VOZ("out")` and `^VOZ("via")`, they do not ask if they should not) and
`corpus/_t_perfiles.mjs` is the bench per algorithm (22 checks: vera's critique, HTML
table, nacho's form, rita's warning…).

`rutinas/index.json` is the dropdown index (`id`, `nombre`, `desc`, `algoritmo`); the
routine that runs is always the `.m` loaded in the editor.

### Asking the user: `user:ask`

Inside a routine, `$DEVICE("user:ask", "pregunta")` **opens a modal and waits**. The
engine yields, the page shows the question, you answer, and the routine continues
with your answer in the variable:

```m
 I NF=0 D
 . S ASK1=$DEVICE("user:ask","¿Qué tamaño tiene tu empresa y dónde lo pondrías?")
 . I ASK1'="" S Q=Q_" (contexto del CTO: "_ASK1_")"
```

There are **two** ways to resolve it from JS, and both work:

1. **`m_execute_async(compilado, globals, rutinas, llm_cb, user_cb)`** — the one
   `demo/voz/core/motor.js` uses. The loop is in Rust (`wasm.rs`), and it calls
   `user_cb(id, pregunta)` → `m_user_inject`.
2. **Manual loop** (`m_execute_resume` + `m_user_pending()` + `m_user_inject`) — the
   pattern of ECOS `/play` (`askUserModal`). More code, but you control the modal, the
   widgets and the state.

**The trap that cost finding**: the guard cannot be `I ASK1=0`. In M-Light `""=0` is
**false** (unlike classic MUMPS), so an empty variable never enters the `IF`. What
goes is `I ASK1=""`, `I ASK1'=""` or `I +ASK1=0` (measured: `A=[] eq0_NO empty_SI
plus_SI`).

Design consequence: **the question consumes one model turn if you then call the LLM**,
and the host deduplicates by text. A routine that asks twice makes two `user:ask`s and
(if it comes to it) several `llm:call`s — and that is fine: it is the routine that
decides, not the host.

### Form: several questions and widgets in a single "user:ask"

If the text starts with `form:` and you carry a JSON, the page opens a **form** and
returns the fields as **JSON**:

```m
 S ESQ="form:{""title"":""antes de responder"",""fields"":[{""id"":""tam"",""label"":""¿Tamaño?"",""type"":""select"",""options"":[""1-10"",""51-200"",""+200""]},{""id"":""presu"",""label"":""Presupuesto"",""type"":""range"",""min"":0,""max"":5000}]}"
 S R=$DEVICE("user:ask",ESQ)        ; R = {"tam":"51-200","presu":500}
```

`fields[]`: `id`, `label`, `type`, `options`, `default`, `placeholder`, `required`,
`pattern`, `min`, `max`, `step`. Types: `text`, `textarea`, `select`, `radio`,
`checkbox`, `range`. `required` empty or a `pattern` that does not match block the
send; «saltar» returns the default values (it never hangs). The modal lives in
`demo/voz/form-modal.js`; free text stays in the one-question modal. **Nacho** uses
it: where it is going and whether there is coverage, in a single round.

**And it does not ask twice.** What the user answers is saved in the **notes**
(`^VOZ("nota",1..nNotas)`, the host saves `^VOZ("notaNueva")` and re-injects them each
round) as a line `nacho|{"donde":"barco","cobertura":"no"}`. If it is there, the
routine **does not open the form** and puts the data into the prompt as «datos ya
sabidos».

A profile is a loose file (`demo/voz/rutinas/*.m`) that the host downloads from the
server (`rutinas/index.json`); there is no need to touch JS to add or change one.

### The voice bar

`probar la voz`, `pausar` and `parar la voz` are **always in sight** under the
question, outside «Ajustes avanzados» (before you had to open the drawer to test the
voice). A chip `voz:` says the active engine and switches to `silencio` when stopped
(which silences the rest of the round).

### Two voice engines (and why both are kept)

The demo lets you choose, and remembers the choice:

| engine | what it uses | what it is for |
|---|---|---|
| **ecosistema (mp3)** | `POST cadences.app/api/tts` → playable mp3 | quality and **no cut at startup**; needs network |
| **navegador (sin red)** | `speechSynthesis` | **0 audio requests**: it is the path that survives in a fork of the repo without the ecosystem's infrastructure |
| silencio | — | test the engine without audio |

The browser one has a defect that **cannot be fixed from code**: it eats ~0.5 s of the
start of the first utterance and does not expose the buffer. It is mitigated by
prefixing a short filler («Mira, …») so that what is cut is filler, and by warming up
the synthesizer with a phrase at almost zero volume. With the mp3 the problem
disappears because the player commands, not the synthesizer.

## Bench with metrics (2026-12-19)

`/demo/bench/` publishes what the RAG measures today on what the model receives:
**recall@4**, **MRR** and **abstention** on control questions, with date, machine and
corpus size (identifier `hash_docs` in `corpus.json`). It is deterministic (simulated
model) and is regenerated with `node corpus/_t_bench.mjs`; the complete chain is
`bash tools/cadena.sh` (corpus -> routines -> benches -> bench with metrics -> site; a
red bench stops). The decisions are in ADR-010 (the demo's RAG) and ADR-011 (changes
index: the commits of lumen-protocol and lumen-wasm travel as
`cambios/<repo>/<hash>#0` and are queried when the question talks about
changes/history/commits/versions).
