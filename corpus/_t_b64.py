import base64, pathlib

# Rutina de SOLO LECTURA para ver si hay claves y si se puede abrir la PDB
# (el servidor la tiene abierta: LMDB permite lectores, pero no dos escritores)
m = '''PRUEBA ; solo lectura: que claves hay en ^LLMKEY
 N K,C
 S K="",C=0
 F  S K=$O(^LLMKEY(K)) Q:K=""  D
 . S C=C+1
 . W "clave: ",K," label=",$G(^LLMKEY(K,"label"))," revocada=",$G(^LLMKEY(K,"revoked")),!
 W "total: ",C,!
 Q
'''
pathlib.Path('/tmp/PRUEBA.m').write_text(m, encoding='utf-8', newline='\n')
b64 = base64.b64encode(m.encode()).decode()
print(b64)
