ECO ; Anti-eco: ¿lo que oyó el micro es nuestra propia voz?
 ; Portado de zaelar (voice/echo_text.py: SHARE=0.7, MIN_WORDS=2).
 ;
 ; Entrada (globals, ya normalizadas por el host: minusculas, sin acentos, solo
 ; letras y digitos separados por espacios):
 ;   ^ECO("oido")   palabras transcritas por el reconocedor
 ;   ^ECO("linea")  lo que acabamos de decir por el altavoz
 ; Salida:
 ;   ^ECO("res")     1 = es eco (descartar) · 0 = es del usuario
 ;   ^ECO("detalle") "eco 3/3" · "no 0/2"  (para mirarlo, no adivinarlo)
 ;
 ; Sin bucles anidados ni I a mitad de linea: etiquetas y G.
 N H,S,NH,NS,I,J,K,N,HAY
 S H=^ECO("oido"),S=^ECO("linea")
 S NH=$L(H," "),NS=$L(S," "),HAY=0,I=1
 I NH<2 S ^ECO("res")=0,^ECO("detalle")="no 0/0 (menos de 2 palabras)" Q
 I NS<1 S ^ECO("res")=0,^ECO("detalle")="no 0/0 (no hemos dicho nada)" Q
 S J=0
BUCLE S J=J+1 I J>NH G FIN
 S N=$P(H," ",J),K=I
BUSCA I K>NS G NOSIG
 I $P(S," ",K)=N S HAY=HAY+1,I=K+1 G BUCLE
 S K=K+1 G BUSCA
NOSIG G BUCLE
FIN S ^ECO("res")=$S(HAY*10>=NH*7:1,1:0)
 S ^ECO("detalle")=$S(^ECO("res"):"eco ",1:"no ")_HAY_"/"_NH
 Q
