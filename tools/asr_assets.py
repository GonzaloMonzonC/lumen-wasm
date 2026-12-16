# -*- coding: utf-8 -*-
"""Prepara los assets de ReconLocal (STT local) en demo/voz/asr/ a partir de las fuentes
ya descargadas en _proto_asr (speech-asr npm + modelo SURUS zipformer-30M es int8).

Por qué así: el paquete .data de emscripten con el modelo (36,9 MB) NO cabe en Cloudflare
Pages (límite 25 MiB por fichero). Se parte el encoder en 2 trozos y los onnx se escriben
en el FS de emscripten desde JS (recon_local.js), con el loadPackage sin ficheros.

Uso: python3 tools/asr_assets.py
"""
import pathlib
import re
import shutil

SRC = pathlib.Path('C:/Users/gonzalo/_proto_asr')
LIB = SRC / 'package' / 'dist' / 'lib'
MODELO = SRC / 'model'
OUT = pathlib.Path(__file__).resolve().parent.parent / 'demo' / 'voz' / 'asr'
(Model := OUT / 'model').mkdir(parents=True, exist_ok=True)

# 1) js del wasm con loadPackage VACÍO (sin .data: los onnx se escriben por FS en JS)
js = (LIB / 'sherpa-onnx-wasm-main-asr.js').read_text(encoding='utf-8')
patron = re.compile(r'loadPackage\(\{"files":\[.*?\],"remote_package_size":\d+\}\)', re.S)
if len(patron.findall(js)) != 1:
    raise SystemExit('loadPackage no encontrado')
js2 = patron.sub(lambda m: 'loadPackage({"files":[],"remote_package_size":0})', js, count=1)
(OUT / 'sherpa-onnx-wasm-main-asr.js').write_text(js2, encoding='utf-8')

# 2) data vacío (el loader lo pide; 0 bytes)
(OUT / 'sherpa-onnx-wasm-main-asr.data').write_bytes(b'')

# 3) wasm + helper (el helper trae createOnlineRecognizer global)
shutil.copy2(LIB / 'sherpa-onnx-wasm-main-asr.wasm', OUT / 'sherpa-onnx-wasm-main-asr.wasm')
shutil.copy2(LIB / 'sherpa-onnx-asr.js', OUT / 'sherpa-onnx-asr.js')

# 4) modelo: tokens/decoder/joiner tal cual (nombres que espera el helper) y encoder en 2 trozos
shutil.copy2(MODELO / 'tokens.txt', Model / 'tokens.txt')
shutil.copy2(MODELO / 'decoder.int8.onnx', Model / 'decoder.onnx')
shutil.copy2(MODELO / 'joiner.int8.onnx', Model / 'joiner.onnx')
enc = (MODELO / 'encoder.int8.onnx').read_bytes()
mitad = len(enc) // 2
(Model / 'encoder.0.bin').write_bytes(enc[:mitad])
(Model / 'encoder.1.bin').write_bytes(enc[mitad:])
print('encoder', len(enc), '->', mitad, '+', len(enc) - mitad)

# 5) wav de prueba para el banco headless (texto: «Que es el digest recalculable de Lumen…»)
shutil.copy2(SRC / 'es1.wav', OUT / '_es1.wav')

for p in sorted(OUT.rglob('*')):
    if p.is_file():
        print(' ', p.relative_to(OUT), round(p.stat().st_size / 1e6, 2), 'MB')
