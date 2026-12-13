import base64, hashlib, hmac, pathlib, secrets, subprocess, sys

# 1) secreto nuevo para la demo (no se imprime)
sec = secrets.token_hex(24)
pathlib.Path('/tmp/vozdemo.key').write_text(sec, encoding='utf-8')

# 2) hash como lo calcula el nodo: HMAC-SHA256(pepper, secreto) en hex
pepper = 'lumen-dev-pepper'      # el Asus no tiene LUMEN_KEY_PEPPER (comprobado)
h = hmac.new(pepper.encode(), sec.encode(), hashlib.sha256).hexdigest()

# 3) rutina que la escribe en la PDB
m = f'''CREACLAVE ; crea la clave del voicebot (label voz-demo)
 S ^LLMKEY("vozdemo","hash")="{h}"
 S ^LLMKEY("vozdemo","label")="voz-demo"
 S ^LLMKEY("vozdemo","revoked")=0
 S ^LLMKEY("vozdemo","expires")=0
 S ^LLMKEY("vozdemo","workspace")="voz-demo"
 S ^LLMKEY("vozdemo","politica")="cortesia"
 W "creada",!
 Q
'''
b64 = base64.b64encode(m.encode()).decode()
ssh = ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'Gonza@192.168.1.20']

w = subprocess.run(ssh + [f'powershell -NoProfile -Command "[IO.File]::WriteAllBytes(\'C:\\\\LUMEN\\\\rutinas\\\\CREACLAVE.m\',[Convert]::FromBase64String(\'{b64}\'))"'],
                   capture_output=True, text=True)
print('escritura:', (w.stdout + w.stderr).strip()[:80] or 'ok')

r = subprocess.run(ssh + ['C:\\LUMEN\\lumen-mvm.exe -p C:\\LUMEN\\pdb.lmdb -r C:\\LUMEN\\rutinas -e "D ^CREACLAVE"'],
                   capture_output=True, text=True)
print('ejecucion:', (r.stdout + r.stderr).strip().splitlines()[-2:])
print('secreto guardado en /tmp/vozdemo.key (' + str(len(sec)) + ' chars)')
