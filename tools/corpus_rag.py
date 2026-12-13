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


def trozos(texto: str, tope: int = MAX) -> list[str]:
    parrafos = [p.strip() for p in re.split(r"\n\s*\n", texto) if p.strip()]
    salida, buf = [], ""
    for p in parrafos:
        if len(buf) + len(p) + 2 <= tope:
            buf = (buf + "\n\n" + p).strip()
        else:
            if buf:
                salida.append(buf)
            buf = p[:tope]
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
            docs.append({"id": f"{s}#{i}", "url": f"{BASE_DOCS}/{s}.html", "t": titulo,
                         "x": (titulo + ". " + t) if i == 0 else t})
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
