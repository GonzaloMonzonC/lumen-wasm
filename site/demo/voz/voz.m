VOZ ; Voicebot con documentacion, memoria de la conversacion y tono
 ; Entrada:  ^VOZ("in")   pregunta (ya sin eco)
 ;           ^VOZ("gen")  1 si es pregunta general ("hablame de Lumen")
 ;           ^VOZ("hist") historial de turnos anteriores (lo arrastra el host)
 ;           ^VOZ("turno") cuantos turnos lleva
 ; Salida:   ^VOZ("out")  frase a pronunciar
 ;           ^VOZ("tono") neutral | entusiasta | serio | duda
 ;           ^VOZ("ctx")  trozos usados · ^VOZ("via") por donde ha ido
 ;           ^VOZ("hist") historial actualizado (el host lo guarda)
 ;
 ; Límites del motor (M-Light v3.0.0-rust, medidos el 13-dic-2026): `G` a una
 ; etiqueta da MLABEL, y usar I o D como variables da MUNDEF (son comandos).
 ; Por eso aquí no hay saltos ni bucles: todo lineal.
 N Q,R,H,P,X,GEN,TONO
 ; El contador de turnos lo lleva el host: cualquier escritura ANTES de la
 ; cesion se ejecuta dos veces (el motor re-ejecuta el prologo al reanudar).
 S Q=$G(^VOZ("in")),GEN=+$G(^VOZ("gen")),H=$G(^VOZ("hist"))
 S ^VOZ("via")=""
 K ^VOZ("out"),^VOZ("ctx"),^VOZ("tono")
 I Q="" S ^VOZ("out")="No te he oido." Q
 ; --- 1) la regla manda: esto no lo decide un modelo (y tambien cuenta como turno)
 I $P(Q,"precio",1)'=Q S ^VOZ("out")="El precio lo fija la regla, no el modelo.",^VOZ("via")="regla",^VOZ("tono")="serio",^VOZ("hist")=H_$C(10)_"U: "_Q_$C(10)_"A: "_^VOZ("out") Q
 ; --- 2) buscar: una pregunta general usa el MAPA, no trozos sueltos
 I GEN S R=$DEVICE("rag:query","mapa de la documentacion de LUMEN",,1,,0)
 I 'GEN S R=$DEVICE("rag:query",Q,,4,,0)
 I 'GEN,R="" S ^VOZ("ctx")="",^VOZ("via")="rag-vacio",^VOZ("out")="No encuentro eso en la documentacion." Q
 S ^VOZ("ctx")=R
 ; --- 3) el prompt: memoria + trozos + una linea de TONO para poder expresarlo
 S P="Responde en espanol, en una o dos frases, usando SOLO estos trozos de la documentacion de LUMEN. Si no cubren la pregunta, dilo sin adornos."
 I GEN S P="El usuario pregunta en general. Responde en dos frases con lo que dice este mapa de la documentacion e invítale a preguntar por una seccion concreta."
 S P=P_" Empieza SIEMPRE con una linea con exactamente este formato: TONO: neutral (o entusiasta, o serio, o duda). Despues, la respuesta."
 I H'="" S P=P_" HISTORIAL DE LA CONVERSACION (turnos anteriores; usalo si la pregunta se refiere a algo ya dicho):"_H
 S P=P_" TROZOS:"_R_" PREGUNTA:"_Q
 S X=$DEVICE("llm:call",P)
 ; Con llm_cb llega el texto pelado; con m_llm_inject, "1^texto". Si el modelo
 ; cae, el motor devuelve "LLM_ERROR: ...", no "NADA".
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X="NADA"
 I X="NADA" S ^VOZ("out")="Sin modelo. Lo que he encontrado: "_$P(R,$C(10),1),^VOZ("via")="rag-sin-modelo" Q
 ; --- 4) separar el TONO de lo que se pronuncia
 S TONO="neutral"
 I $E(X,1,5)="TONO:" S TONO=$P($P(X,":",2),$C(10),1) S X=$P(X,$C(10),2,99)
 S ^VOZ("tono")=TONO,^VOZ("out")=X,^VOZ("via")=$S(GEN:"mapa+modelo",1:"rag+modelo")
 ; --- 5) memoria: se apunta el turno y se recorta (lo viejo se tira)
 S H=H_$C(10)_"U: "_Q_$C(10)_"A: "_X
 I $L(H)>1200 S H=$E(H,$L(H)-1199,$L(H))
 S ^VOZ("hist")=H
 Q
