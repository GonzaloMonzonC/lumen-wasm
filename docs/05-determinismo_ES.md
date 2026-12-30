# Determinismo: el navegador da el mismo resultado que el servidor

Esto es lo que separa un intérprete de un juguete. La misma rutina, ejecutada en
WASM y en nativo, produce **el mismo digest**.

## Cómo se comprueba

```bash
cd implementations/rust/lumen-m-light
LUMEN_REPO=<ruta-del-repo> python test_wasm_vs_nativo.py
```

**11 casos, mismo digest.** `PASS` o `FALLO`, sin zona gris. Los casos incluyen
los que suelen romper estas cosas:

| Caso | Por qué está |
|---|---|
| `0.1 + 0.2` | precisión de coma flotante (ULP) entre backends |
| `1/3` | decimales periódicos y su redondeo |
| negativos | signo y `$PIECE` |
| bucle con ramas | control de flujo y `$TEST` |
| subíndices anidados | orden de `$ORDER` |
| varios namespaces | aislamiento del estado |
| sobrescritura | última escritura gana |

## Por qué esto no es trivial

Un intérprete que hace aritmética, ordena subíndices y serializa texto tiene
muchas formas de dar "casi lo mismo": un `f64` que redondea distinto, un
`$ORDER` que ordena `"10"` antes que `"9"`, un `$PIECE` que se come un
separador de más. En un servidor no se nota; en el borde, el mismo dato daría dos
respuestas según dónde se ejecute — y eso invalida cualquier auditoría.

El test no compara "que funcione": compara **digests**. Si cambian, algo cambió
de comportamiento aunque el resultado "parezca" bien.

## La trampa del falso rojo

Si `pkg/` no está construido, los 11 casos fallan con `ERR_MODULE_NOT_FOUND` y el
test **antiguo** los contaba como divergencia:

```
FALLO: 11 caso(s) divergen -> entero, string, decimal exacto, ...
       WASM y nativo NO son intercambiables en esos casos.
```

Es falso y asusta. Ahora el script distingue **tres** situaciones con códigos
distintos:

| Situación | Qué dice | Exit |
|---|---|---|
| Falta `pkg/` | `NO EJECUTABLE: pkg/ no construido` | **2** |
| El wasm no ejecuta | `ERROR DE EJECUCIÓN en N casos` | 1 |
| Digests distintos de verdad | `FALLO: N casos con digest DISTINTO` | 1 |
| Todo bien | `PASS: 11 casos, mismo digest` | 0 |

**Error de ejecución ≠ digest distinto.** Son problemas distintos y ahora se
reportan distinto.
