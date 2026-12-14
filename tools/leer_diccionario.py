#!/usr/bin/env python3
"""Lee en voz alta el diccionario de pronunciación: «TERMINO. Se dice: COMO-SE-DICE».

Genera varios mp3 (el endpoint tiene tope de ~700 chars por petición) y los deja en
una carpeta temporal para pegarlos en el chat. No entra en el repo.

  python3 tools/leer_diccionario.py
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DICC = RAIZ / 'demo' / 'voz' / 'pronunciacion.json'
API = 'https://cadences.app/api/ecos/voz'
VOZ = 'alvaro'
TOPE = 620          # el endpoint corta alrededor de 700
SALIDA = Path(tempfile.gettempdir()) / 'diccionario_voz'


def trozos(entradas):
    """Agrupa las entradas en peticiones de como mucho TOPE caracteres."""
    grupos, actual = [], []
    for termino, dice in entradas:
        frase = f'{termino}. Se dice: {dice}.'
        if actual and sum(len(x) + 1 for x in actual) + len(frase) > TOPE:
            grupos.append(actual)
            actual = []
        actual.append(frase)
    if actual:
        grupos.append(actual)
    return grupos


def main():
    datos = json.loads(DICC.read_text(encoding='utf-8'))
    entradas = list(datos['dice'].items())
    if '--solo' in sys.argv:
        n = int(sys.argv[sys.argv.index('--solo') + 1])
        entradas = entradas[:n]

    SALIDA.mkdir(parents=True, exist_ok=True)
    grupos = trozos(entradas)
    print(f'{len(entradas)} términos en {len(grupos)} audios')

    hechos = []
    for i, grupo in enumerate(grupos, 1):
        texto = ' '.join(grupo)
        destino = SALIDA / f'diccionario_{i}.mp3'
        cuerpo = json.dumps({'text': texto, 'speaker': VOZ, 'formato': 'mp3', 'limpiar': 0})
        r = subprocess.run(
            ['curl', '-s', '-o', str(destino), '-w', '%{http_code}', '-X', 'POST', API,
             '-H', 'Content-Type: application/json', '--data-binary', '@-', '--max-time', '90'],
            input=cuerpo.encode('utf-8'), capture_output=True)
        codigo = r.stdout.decode().strip()
        kb = destino.stat().st_size / 1024 if destino.exists() else 0
        print(f'  {destino.name}: HTTP {codigo} · {kb:.0f} KB · {len(texto)} chars')
        if codigo == '200' and kb > 1:
            hechos.append(str(destino))

    print()
    for h in hechos:
        print(h)


if __name__ == '__main__':
    main()
