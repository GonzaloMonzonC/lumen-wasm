# -*- coding: utf-8 -*-
"""Genera demo/voz/vocabulario.json — terminos del corpus para CORREGIR EL DICTADO (STT).

Es lo inverso de diccionario_voz.py: alli «como se DICE» un termino; aqui «que termino
es» cuando el reconocedor lo transcribe mal («salo» → «Zalo», «lumen» → «LUMEN»).

La lista es CURADA (se propuso auto con siglas/nombres propios del corpus y se reviso a
mano: el automatico traia restos de logs y rutinas — S7F3, WARNING, HIBERNATE, AGENTE.m,
paths.DB...). Se suma lo que hay en pronunciacion.json ('dice') para no tener dos listas
descolgadas. Uso:  python tools/vocabulario_voz.py
"""
import json
import pathlib
import unicodedata

RAIZ = pathlib.Path(__file__).resolve().parent.parent
pronun = json.loads((RAIZ / 'demo/voz/pronunciacion.json').read_text(encoding='utf-8'))

# Siglas, nombres propios y terminos de dominio (siglas del protocolo LUMEN y del
# ecosistema). Todo lo que aqui va debe ser algo que un dictado es-ES podria torcer.
CURADOS = [
    # protocolo / motor
    'LUMEN', 'M-Light', 'MVM', 'PDB', 'DDP', 'MCP', 'MUMPS', 'MSM', 'RAG', 'WASM',
    'SHM', 'QUIC', 'TLS', 'LMDB', 'SQLite', 'SQL', 'ADR', 'BM25', 'A2A', 'TF-IDF',
    'SSE', 'STT', 'TTS', 'QPU', 'KV', 'NAS', 'API', 'HTTP', 'HTTPS', 'JSON', 'JSON-RPC',
    'LLM', 'ML-DSA', 'ML-DSA-65', 'ML-KEM-768', 'SLH-DSA', 'Ed25519', 'ISO8583',
    'HMAC-SHA256', 'X-DDP-HMAC', 'UTF-8', 'FTS5', 'GOTO', 'XECUTE', 'HOROLOG',
    'FNUMBER', 'MCPSEQ', 'LLMKEY', 'M-Agent', 'B-tree', 'lumen-nodo', 'lumen-mvm',
    'llm:call', 'rag:query', 'm_light', 'ProjectOS', 'Tuna-17',
    # sistema / hardware / redes
    'PC', 'OS', 'CPU', 'RAM', 'SSD', 'HDD', 'NVMe', 'GB', 'MB', 'KB', 'Hz', 'kHz',
    'GHz', 'UDP', 'DNS', 'PKI', 'PQC', 'SLA', 'RFC', 'SSH', 'Git', 'CI', 'CRDT',
    'FIPS', 'GDPR', 'BFT', 'P2P', 'STUN', 'CGNAT', 'SaaS', 'OSS', 'MIT', 'FFI',
    'SIMD', 'KPIs', 'LWW', 'ABI', 'ACL', 'WebSocket', 'WebAssembly', 'JavaScript',
    'Markdown', 'Wi-Fi', 'macOS', 'Cloudflare', 'GitHub', 'OpenAI', 'PostgreSQL',
    'MongoDB', 'Redis', 'DynamoDB', 'FoundationDB', 'Apple', 'Intel', 'Lenovo',
    'Ryzen', 'EPYC', 'Raspberry', 'Synology', 'Meshtastic', 'Micronetics', 'LoRa',
    # ecosistema / personas
    'Zalo', 'Angi', 'Lisa', 'Tom', 'Campo', 'Poli', 'Hermes', 'Cadences', 'Neferu',
    'Danae', 'Vallmoll', 'VeriFactu', 'NutriNen', 'DeepSeek', 'OpenRouter',
    'Firecrawl', 'Monz',
]
EXTRAS = []


def clave(w):
    s = unicodedata.normalize('NFD', w.lower())
    return ''.join(c for c in s if not ('\u0300' <= c <= '\u036f'))


terminos = []
vistos = set()


def add(w):
    if not w or len(w) < 2:
        return
    k = clave(w)
    if k in vistos:
        return
    vistos.add(k)
    terminos.append(w)


for w in CURADOS + EXTRAS:
    add(w)
for k in (pronun.get('dice') or {}).keys():
    if not k.startswith('_'):
        add(k)

salida = {
    '_nota': ('Vocabulario para CORREGIR EL DICTADO (STT): demo/voz/vocabulario.js › '
              'corregirDictado(). Lo inverso de pronunciacion.json (aqui que termino es; '
              'alli como se dice). Lista curada a mano; generada/validada por '
              'tools/vocabulario_voz.py.'),
    'terminos': terminos,
}
ruta = RAIZ / 'demo/voz/vocabulario.json'
ruta.write_text(json.dumps(salida, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print('terminos:', len(terminos))
print(', '.join(terminos))
