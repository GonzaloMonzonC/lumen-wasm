 ; ESPERA — endpointing SEMÁNTICO del dictado, en ms (pedido por Gonzalo 16-dic-2026).
 ; Vive en el MOTOR (MVM M-Light) y el live la llama por m_execute síncrono:
 ;   globals ^VOZ("in")=texto dictado · ^VOZ("ios")=1|0 · ^VOZ("eager")=low|auto|high
 ;   salida: WRITE con los ms a esperar antes de enviar la pregunta.
 ;
 ; Regla (la misma de demo/voz/endpoint.js, que queda de respaldo y de oráculo de test):
 ;   - acaba en ? ! . …            -> frase cerrada  -> CORTA
 ;   - acaba en conector/artículo  -> va a seguir    -> LARGA
 ;   - interrogativa sin signo (¿ / que cómo cuándo … / «por qu…») -> CORTA
 ;   - resto                       -> MEDIA
 ;   - eagerness (como semantic_vad de OpenAI): high ×0.6 · low ×1.5
 ;   CORTA/MEDIA/LARGA escritorio = 250/500/1000 · iOS = 400/1100/1600
 ;
 ; Dialecto medido en este MVM:
 ;   - $E(X,n) va de n AL FINAL (un carácter = $E(X,n,n));
 ;   - F sin límite (F  Q:) da MUNDEF -> bucles acotados;
 ;   - POSTCONDICIONAL S: con un literal que lleve ESPACIOS rompe el parser
 ;     ($E(T,1,6)="por qu" → MUNDEF) -> aquí todo va con I ... S ...;
 ;   - $TR de 3 args sí trabaja con acentos; los strings son por CARÁCTER.
 N T,IOS,EAG,MS,CORTA,MEDIA,LARGA,CLS,ULT,PAL,POS,K,CONE,INTER,I2
 S T=$G(^VOZ("in")),IOS=+$G(^VOZ("ios")),EAG=$G(^VOZ("eager"))
 S T=$TR(T,"ÁÉÍÓÚÜÑáéíóúüñ","AEIOUUNaeiouun")
 S T=$TR(T,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz")
 S I2=$L(T)
 F K=1:1:I2 D
 . I $L(T)>0 D
 . . I $E(T,1,1)=" " S T=$E(T,2,$L(T))
 F K=1:1:I2 D
 . I $L(T)>0 D
 . . I $E(T,$L(T),$L(T))=" " S T=$E(T,1,$L(T)-1)
 S CORTA=250,MEDIA=500,LARGA=1000
 I IOS S CORTA=400,MEDIA=1100,LARGA=1600
 S MS=MEDIA,CLS=0
 I $L(T)>0 D
 . S ULT=$E(T,$L(T),$L(T))
 . I ULT="?" S CLS=1
 . I ULT="!" S CLS=1
 . I ULT="." S CLS=1
 . I ULT="…" S CLS=1
 . I CLS=0 D
 . . S POS=0
 . . F K=1:1:$L(T) D
 . . . I $E(T,K,K)=" " S POS=K
 . . S PAL=$E(T,POS+1,$L(T))
 . . S CONE=" y e o u ni que pero porque pues sino aunque mientras cuando como donde si a al de del en con sin para por los las un una unos unas el la lo mi mis tu tus su sus este esta ese esa esto eso mas tambien ademas entre hacia hasta segun sobre tras me te le nos os se "
 . . I $F(CONE," "_PAL_" ")>0 S CLS=2
 . . I CLS=0 D
 . . . I $E(T,1,1)="¿" S CLS=1
 . . . I CLS=0 D
 . . . . I $E(T,1,6)="por qu" S CLS=1
 . . . I CLS=0 D
 . . . . S INTER=" que como cuando donde cual cuales cuanto cuanta cuantos cuantas quien quienes "
 . . . . I $F(INTER," "_$P(T," ",1)_" ")>0 S CLS=1
 I CLS=1 S MS=CORTA
 I CLS=2 S MS=LARGA
 I EAG="high" S MS=MS*3\5
 I EAG="low" S MS=MS*3\2
 W MS
