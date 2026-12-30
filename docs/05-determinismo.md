# Determinism: the browser gives the same result as the server

This is what separates an interpreter from a toy. The same routine, executed in
WASM and natively, produces **the same digest**.

[Español](05-determinismo_ES.md)

## How it is checked

```bash
cd implementations/rust/lumen-m-light
LUMEN_REPO=<ruta-del-repo> python test_wasm_vs_nativo.py
```

**11 cases, same digest.** `PASS` or `FALLO`, no grey area. The cases include the
ones that usually break this kind of thing:

| Case | Why it is there |
|---|---|
| `0.1 + 0.2` | floating-point precision (ULP) between backends |
| `1/3` | repeating decimals and their rounding |
| negatives | sign and `$PIECE` |
| loop with branches | control flow and `$TEST` |
| nested subscripts | `$ORDER` order |
| several namespaces | state isolation |
| overwrite | last write wins |

## Why this is not trivial

An interpreter that does arithmetic, sorts subscripts and serialises text has many
ways of giving "almost the same": an `f64` that rounds differently, a `$ORDER` that
sorts `"10"` before `"9"`, a `$PIECE` that swallows one separator too many. On a
server you do not notice; at the edge, the same datum would give two answers
depending on where it runs — and that invalidates any audit.

The test does not compare "that it works": it compares **digests**. If they change,
some behaviour changed even if the result "looks" right.

## The false-red trap

If `pkg/` is not built, the 11 cases fail with `ERR_MODULE_NOT_FOUND` and the **old**
test counted them as divergence:

```
FALLO: 11 caso(s) divergen -> entero, string, decimal exacto, ...
       WASM y nativo NO son intercambiables en esos casos.
```

It is false and it scares you. Now the script distinguishes **three** situations
with different codes:

| Situation | What it says | Exit |
|---|---|---|
| `pkg/` missing | `NO EJECUTABLE: pkg/ no construido` | **2** |
| The wasm does not run | `ERROR DE EJECUCIÓN en N casos` | 1 |
| Genuinely different digests | `FALLO: N casos con digest DISTINTO` | 1 |
| All good | `PASS: 11 casos, mismo digest` | 0 |

**Execution error ≠ different digest.** They are different problems and now they are
reported differently.
