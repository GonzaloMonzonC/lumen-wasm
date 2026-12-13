import base64, hashlib, hmac, pathlib, secrets, subprocess

# formato REAL (serve.rs::make_key): lm_<id 16 hex>_<secreto 64 hex>
kid = secrets.token_hex(8)            # 16 hex -> indice de ^LLMKEY
sec = secrets.token_hex(32)           # 64 hex -> secreto
clave = f'lm_{kid}_{sec}'
pathlib.Path('C:/tmp/vozdemo.key').write_text(clave, encoding='utf-8')

pepper = 'lumen-dev-pepper'           # el Asus no define LUMEN_KEY_PEPPER
h = hmac.new(pepper.encode(), sec.encode(), hashlib.sha256).hexdigest()

m = f'''CREACLAVE ; clave del voicebot en el formato del motor (lm_id_secreto)
 K ^LLMKEY("vozdemo")
 S ^LLMKEY("{kid}","hash")="{h}"
 S ^LLMKEY("{kid}","label")="voz-demo"
 S ^LLMKEY("{kid}","revoked")=0
 S ^LLMKEY("{kid}","expires")=0
 S ^LLMKEY("{kid}","workspace")="voz-demo"
 W "creada: {kid}",!
 Q
'''
b64 = base64.b64encode(m.encode()).decode()
ssh = ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'Gonza@192.168.1.20']
w = subprocess.run(ssh + [f'powershell -NoProfile -Command "[IO.File]::WriteAllBytes(\'C:\\\\LUMEN\\\\rutinas\\\\CREACLAVE.m\',[Convert]::FromBase64String(\'{b64}\'))"'], capture_output=True, text=True)
print('escritura:', (w.stdout + w.stderr).strip()[:60] or 'ok')
r = subprocess.run(ssh + ['C:\\LUMEN\\lumen-mvm.exe -p C:\\LUMEN\\pdb.lmdb -r C:\\LUMEN\\rutinas -e "D ^CREACLAVE"'], capture_output=True, text=True)
print('ejecucion:', [l for l in (r.stdout + r.stderr).splitlines() if 'creada' in l or 'completed' in l])
print('clave guardada en C:/tmp/vozdemo.key · id', kid)
