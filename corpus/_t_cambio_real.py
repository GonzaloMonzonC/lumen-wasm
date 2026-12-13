import json, urllib.request, pathlib, re

RAIZ = 'C:/Users/gonzalo/Documents/GitHub/lumen-wasm/'
rutina = pathlib.Path(RAIZ + 'demo/voz/voz.m').read_text(encoding='utf-8').replace('\r', '')
print('rutina actual:', len(rutina), 'caracteres,', len(rutina.split('\n')), 'lineas')

def pide(url, cuerpo, extra=None, ms=180000):
    cab = {'Content-Type': 'application/json', 'Origin': 'https://lumen-wasm.cadences.app',
           'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
           'Accept': 'application/json, text/event-stream'}
    if extra: cab.update(extra)
    req = urllib.request.Request(url, data=json.dumps(cuerpo).encode(), headers=cab, method='POST')
    with urllib.request.urlopen(req, timeout=ms / 1000) as r:
        return r.read().decode('utf-8', 'replace')

tok = json.loads(pide('https://cadences.app/api/session', {}))['token']

PROMPT = '\n'.join([
    'Eres un asistente que modifica una rutina M (MUMPS) de un motor llamado M-Light.',
    'Reglas del motor: NO existe G a etiquetas (solo D ^RUTINA); no uses I ni D como variables (son comandos);',
    'los devices son $DEVICE("rag:query",pregunta,,k,,0) y $DEVICE("llm:call",prompt);',
    'la salida va en ^VOZ("out") y opcionalmente ^VOZ("tono") (neutral|entusiasta|serio|duda).',
    'Devuelve SOLO la rutina completa, empezando por la linea VOZ y sin explicaciones ni bloques de codigo.',
    'No anadas comentarios nuevos: manten el resto identico.',
    'PETICION DEL USUARIO: responde como si fueras un agente secreto',
    'RUTINA ACTUAL:' + rutina,
])
print('prompt:', len(PROMPT), 'caracteres (~' + str(len(PROMPT) // 4) + ' tokens)\n')

for mt in (3000,):
    crudo = pide('https://cadences.app/api/ai-providers/chat-stream-demos', {
        'email': 'ecos-free@cadences.ai', 'provider': 'openrouter',
        'model': 'nvidia/nemotron-3-ultra-550b:free',
        'messages': [{'role': 'user', 'content': PROMPT}],
        'max_tokens': mt, 'temperature': 0.2, 'freeOnly': True,
    }, {'X-ECOS-Session': tok})
    texto = ''
    for linea in crudo.split('\n'):
        if not linea.startswith('data: '):
            continue
        try:
            d = json.loads(linea[6:])
        except Exception:
            continue
        if d.get('text'):
            texto += d['text']
    texto = texto.strip()
    fin = 'Q' if texto.rstrip().endswith('Q') else 'NO termina en Q'
    print(f'max_tokens={mt}: {len(texto)} chars, {len(texto.split(chr(10)))} lineas | {fin}')
    print('   ultimas 2 lineas:', ' / '.join(texto.rstrip().split('\n')[-2:])[:120])
    print('   lleva ^VOZ("out"):', 'si' if '^VOZ("out")' in texto else 'NO')
    pathlib.Path('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/corpus/_nueva.m').write_text(texto, encoding='utf-8')
    print('   guardada en corpus/_nueva.m')
    print()
