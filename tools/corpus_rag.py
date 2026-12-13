#!/usr/bin/env python3
"""Genera el corpus del RAG en el navegador a partir de lumen-protocol/docs.

Salida: demo/rag/corpus.json
    { "docs": [ {"id","url","t","x"} ] }   x = trozo de texto

El motor lo consume como globals ^RAG("doc", id, "texto").

Troceado: por párrafos, agrupando hasta ~1100 caracteres. Un documento largo da
varios trozos con ids "<slug>#0", "<slug>#1"...; la url es la misma, así que al
citar se puede enlazar al documento.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import unicodedata

MAX = 1100

# Los documentos viven en OTRO sitio: los enlaces tienen que ser absolutos, o
# desde lumen-wasm apuntan a rutas que alli no existen.
# Cuando el dominio propio este enganchado, cambiar esta linea por
#   https://lumen-protocol.cadences.app
BASE_DOCS = "https://lumen-protocol-site.pages.dev"


def slug(rel: str) -> str:
    rel = rel[:-3] if rel.endswith(".md") else rel
    partes = rel.split("/")
    if partes[-1] in ("README", "INDEX"):
        partes = partes[:-1] + ["index"]
    out = []
    for p in partes:
        p = unicodedata.normalize("NFKD", p).encode("ascii", "ignore").decode()
        p = re.sub(r"[^A-Za-z0-9._-]+", "-", p).strip("-").lower()
        out.append(p or "doc")
    return "/".join(out)


def limpia(t: str) -> str:
    t = re.sub(r"```.*?```", " ", t, flags=re.S)      # código fuera: no aporta a la búsqueda
    t = re.sub(r"<!--.*?-->", " ", t, flags=re.S)
    t = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", t)       # imágenes
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)    # enlaces -> texto
    t = re.sub(r"^#{1,6}\s*", "", t, flags=re.M)
    t = re.sub(r"[*_`>|]", " ", t)
    return re.sub(r"[ \t]+", " ", t).strip()


# El device rag:query devuelve solo ~260 caracteres de cada trozo (medido el
# 13-dic-2026): si el numero esta al final del trozo, se pierde y el modelo
# contesta que no lo sabe aunque el documento lo diga. Se adelantan los datos
# que YA estan en el trozo (no se inventa nada): fase 1 paso de 9/12 a 11/12.
RE_DATO = re.compile(
    r"(\d[\d.,]*\s*(?:ms|s|%|×|nodos|docs|documentos|devices|trozos|veces|MB|KB))|(\d+\s*×)|(×\s*\d+)",
    re.I,
)


def datos_de(t: str, tope: int = 8) -> str:
    vistos = []
    for m in RE_DATO.finditer(t):
        d = re.sub(r"\s+", " ", m.group(0)).strip()
        if len(d) > 2 and d.lower() not in (v.lower() for v in vistos):
            vistos.append(d)
    return ("[datos: " + " · ".join(vistos[:tope]) + "] ") if vistos else ""


def trozos(texto: str, tope: int = MAX) -> list[str]:
    """Parte en trozos y CADA TROZO lleva delante la cabecera de su seccion.

    Sin esto, el trozo 5 de un documento largo pierde de que habla: la FAQ tenia
    'en que se diferencia de LangChain' y el trozo que llegaba al modelo hablaba de
    auditoria, sin titulo que lo situara. La cabecera viaja con el trozo, se indexa
    y el modelo ve el tema.                                                        """
    parrafos = [p.strip() for p in re.split(r"\n\s*\n", texto) if p.strip()]
    salida, buf, seccion = [], "", ""
    for p in parrafos:
        cab = re.match(r"^(#{1,6})\s+(.+)$", p.split("\n")[0]) if p.startswith("#") else None
        if cab:
            seccion = cab.group(2).strip()
        etiqueta = (seccion + ". ") if seccion and not p.startswith("#" + " ") else ""
        bloque = etiqueta + p
        if len(buf) + len(bloque) + 2 <= tope:
            buf = (buf + "\n\n" + bloque).strip()
        else:
            if buf:
                salida.append(buf)
            buf = bloque[:tope]
    if buf:
        salida.append(buf)
    return salida


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--docs", default="../lumen-protocol/docs")
    ap.add_argument("--out", default="demo/rag/corpus.json")
    a = ap.parse_args()
    raiz = pathlib.Path(a.docs).resolve()
    docs = []
    for f in sorted(raiz.rglob("*.md")):
        rel = f.relative_to(raiz).as_posix()
        if rel.startswith(("history/", "archive/")):
            continue  # no es guía vigente: fuera del corpus
        # Las páginas de índice/README de una sección son MENÚS: repiten los temas en
        # una lista ("... split-brain y comportamiento de flota") y ganan a los
        # documentos de verdad. Medido: 10 trozos de 733, mediana 184 chars, y eran los
        # que se comían «qué es un split-brain» (11/12 en el banco).
        if f.name.lower() in ("index.md", "readme.md", "readme_es.md"):
            continue
        crudo = f.read_text(encoding="utf-8", errors="replace")
        texto = limpia(crudo)
        if len(texto) < 200:
            continue
        m = re.search(r"^#\s+(.+)$", crudo, re.M)   # del ORIGINAL: limpia() quita los #
        titulo = re.sub(r"[*_`◆]", "", m.group(1)).strip() if m else rel
        titulo = titulo[:90]
        s = slug(rel)
        # Un indice o un README troceado es una lista de rutas, no contenido:
        # gana BM25 por repetir nombres de fichero y arruina la respuesta.
        def sopa(t: str) -> bool:
            return t.count(".md") >= 5 or t.count("]( ") >= 5

        for i, t in enumerate(trozos(texto)):
            if sopa(t):
                continue
            # El titulo va DENTRO del texto indexado: para una pregunta generica
            # ("hablame de Lumen") la unica senal util es el titulo del documento;
            # "lumen" aparece en todos y su IDF no discrimina nada.
            cab = datos_de(t)
            cuerpo = (titulo + ". " + cab + t) if i == 0 else (cab + t)
            docs.append({"id": f"{s}#{i}", "url": f"{BASE_DOCS}/{s}.html", "t": titulo, "x": cuerpo})
        # (probado y DESCARTADO: una "ficha" con todos los datos del documento por
        # separado mejora la recuperacion pero el modelo MEZCLA las cifras — contesto
        # "tarda 11 ms, 5,5 ms y 1.548 ms" —. Las cifras deben viajar con su etiqueta.)

    # Trozo "mapa": el INDEX de la documentacion. Una pregunta general ("hablame
    # de Lumen") no es una busqueda: con esto el modelo puede decir que cubre la
    # documentacion en vez de inventar o rendirse.
    for nombre in ("INDEX_ES.md", "INDEX.md"):
        fmapa = raiz / nombre
        if fmapa.exists():
            limpio = limpia(fmapa.read_text(encoding="utf-8", errors="replace"))
            docs.append({"id": "mapa#0", "url": BASE_DOCS + "/",
                         "t": "Mapa de la documentacion de LUMEN",
                         "x": ("Mapa de la documentacion de LUMEN. " + limpio)[:1600]})
            break

    destino = pathlib.Path(a.out)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(json.dumps({"docs": docs}, ensure_ascii=False),
                       encoding="utf-8")
    kb = destino.stat().st_size / 1024
    print(f"corpus: {len(docs)} trozos de {len({d['url'] for d in docs})} documentos -> {destino} ({kb:.0f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
