#!/usr/bin/env python3
"""Saca del corpus los términos que la voz puede leer mal, con su frecuencia.

No decide la pronunciación: PROPONE. Distinguir «RAG» (se dice *rag*, palabra) de
«PDB» (se dice *pe-de-be*, letras) no lo puede hacer un script; lo decide una persona y
se guarda en demo/voz/pronunciacion.json.

Uso:
  python3 tools/diccionario_voz.py                # top 60 por pantalla
  python3 tools/diccionario_voz.py --todo         # escribe corpus/_candidatos_voz.json

Candidatos (un término es candidato si cumple algo de esto):
  · SIGLA     2-6 letras todas en mayúscula (PDB, RAG, MCP, ADR...)
  · CAMEL     mayúscula no inicial (M-Light, VeriFactu, DeepSeek)
  · DIGITO    letras y números mezclados (BM25, TPV23, ISO8583)
  · SEPARADO  lleva _ : o - entre letras (lumen-nodo, llm:call, m_light)
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
CORPUS = RAIZ / 'site' / 'demo' / 'rag' / 'corpus.json'
SALIDA = RAIZ / 'corpus' / '_candidatos_voz.json'

TOKEN = re.compile(r'[A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9_.:\-]*[A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ]')
LETRAS = re.compile(r'[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]')
DIGITO = re.compile(r'[0-9]')


def tipo(t):
    """Devuelve el tipo de candidato, o None si el término no lo es."""
    nucleo = t.strip('.:-_')
    if len(nucleo) < 2:
        return None
    letras = LETRAS.findall(nucleo)
    if len(letras) < 2:
        return None
    if nucleo.isupper() and 2 <= len(nucleo) <= 6 and nucleo.isalpha():
        return 'SIGLA'
    if DIGITO.search(nucleo) and LETRAS.search(nucleo):
        return 'DIGITO'
    if any(c in nucleo for c in '_:') or ('-' in nucleo.strip('-') and LETRAS.search(nucleo)):
        return 'SEPARADO'
    if any(c.isupper() for c in nucleo[1:]) and letras:
        return 'CAMEL'
    return None


def main():
    d = json.loads(CORPUS.read_text(encoding='utf-8'))
    docs = d['docs'] if isinstance(d, dict) else d
    cuenta, ejemplo, clases = Counter(), {}, {}

    for doc in docs:
        texto = ' '.join([str(doc.get('t') or ''), str(doc.get('x') or '')])
        for m in TOKEN.finditer(texto):
            t = m.group(0)
            clase = tipo(t)
            if not clase:
                continue
            nucleo = t.strip('.:-_')
            cuenta[nucleo] += 1
            clases.setdefault(nucleo, clase)
            if nucleo not in ejemplo:
                ini = max(0, m.start() - 60)
                ejemplo[nucleo] = ('…' + texto[ini:m.end() + 60].replace('\n', ' ') + '…').strip()

    filas = [{'termino': t, 'n': n, 'tipo': clases[t], 'contexto': ejemplo[t]}
             for t, n in cuenta.most_common() if n >= 2]

    por_tipo = Counter(f['tipo'] for f in filas)
    print(f'corpus: {len(docs)} trozos · términos candidatos (≥2 apariciones): {len(filas)}')
    print('  ' + ' · '.join(f'{k} {v}' for k, v in por_tipo.most_common()))
    print()
    print(f'{"#":>4}  {"término":<22} {"tipo":<9} {"n":>5}  contexto')
    for i, f in enumerate(filas[:60], 1):
        print(f'{i:>4}  {f["termino"]:<22} {f["tipo"]:<9} {f["n"]:>5}  {f["contexto"][:88]}')

    if '--todo' in sys.argv:
        SALIDA.write_text(json.dumps(filas, ensure_ascii=False, indent=1), encoding='utf-8')
        print(f'\nescrito {SALIDA.relative_to(RAIZ)} ({len(filas)} términos)')


if __name__ == '__main__':
    main()
