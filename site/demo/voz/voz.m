VOZ ; Voicebot con documentacion, memoria, tono y FOCO de documentos
 ; Entrada:  ^VOZ("in")      pregunta (ya sin eco)
 ;           ^VOZ("gen")     1 si es pregunta general
 ;           ^VOZ("hist")    historial de turnos anteriores
 ;           ^VOZ("focotxt") texto de los documentos EN FOCO (los pone el host)
 ;           ^VOZ("focon")   cuantos documentos hay en foco (para decirlo)
 ; Salida:   ^VOZ("out") · ^VOZ("tono") · ^VOZ("ctx") · ^VOZ("via") · ^VOZ("hist")
 ;
 ; Límites del motor (M-Light v3.0.0-rust, medidos el 13-dic-2026): `G` a una
 ; etiqueta da MLABEL; I y D como variables dan MUNDEF; y al reanudar tras una
 ; cesión se RE-EJECUTA el prólogo (nada de contadores antes del llm:call).
 N Q,R,H,F,NF,P,X,GEN,TONO,MAP,INT
 S Q=$G(^VOZ("in")),GEN=+$G(^VOZ("gen")),H=$G(^VOZ("hist"))
 S F=$G(^VOZ("focotxt")),NF=+$G(^VOZ("focon")),INT=$G(^VOZ("intro"))
 S ^VOZ("via")="",MAP="",P=""   ; NEW deja sin definir: usar MAP sin valor es MUNDEF
 K ^VOZ("out"),^VOZ("ctx"),^VOZ("tono")
 I Q="" S ^VOZ("out")="No te he oido." Q
 ; --- 1) la regla manda: esto no lo decide un modelo
 I $P(Q,"precio",1)'=Q S ^VOZ("out")="El precio lo fija la regla, no el modelo.",^VOZ("via")="regla",^VOZ("tono")="serio",^VOZ("hist")=H_$C(10)_"U: "_Q_$C(10)_"A: "_^VOZ("out") Q
 ; --- 2) buscar: el foco manda, luego el mapa o el corpus
 I GEN S R=$DEVICE("rag:query","mapa de la documentacion de LUMEN",,1,,0)
 I 'GEN S R=$DEVICE("rag:query",Q,,4,,0)
 ; el mapa SIEMPRE: si los trozos son fragmentos sueltos, con esto puede decir que
 ; es LUMEN y que cubre la documentacion, en vez de encogerse de hombros.
 I 'GEN S MAP=$DEVICE("rag:query","mapa de la documentacion de LUMEN",,1,,0)
 ; Si el corpus NO devuelve ni un trozo, el tema no esta documentado: se dice y no
 ; se llama al modelo. Antes se le mandaba el prompt con el foco entero y un modelo
 ; flojo lo repetia tal cual: la respuesta era el prompt (paso con "un chiste").
 I 'GEN,R="" S ^VOZ("ctx")="",^VOZ("via")="fuera-del-corpus",^VOZ("out")="Eso no esta en la documentacion de LUMEN. Puedo hablarte de lo que si esta: la arquitectura, el protocolo, la flota o el motor." Q
 S ^VOZ("ctx")=R
 ; --- 3) el prompt: foco primero, luego memoria y trozos
 S P="Responde en espanol, en una o dos frases, con los TROZOS. Si los trozos no responden la pregunta, dilo en media frase."
 I GEN S P="El usuario pregunta en general. Responde en dos frases con el DOCUMENTO DE ENTRADA y el MAPA, e invítale a preguntar por una seccion concreta."
 I F'="" S P=P_" El usuario ha puesto en FOCO estos documentos: responde con ellos primero; si no cubren la pregunta, usa los trozos y dilo."
 S P=P_" Empieza SIEMPRE con una linea con exactamente este formato: TONO: neutral (o entusiasta, o serio, o duda). Despues, la respuesta."
 I F'="" S P=P_" DOCUMENTOS EN FOCO ("_NF_"):"_F
 I H'="" S P=P_" HISTORIAL DE LA CONVERSACION (usalo si la pregunta se refiere a algo ya dicho):"_H
 ; la intro llega SOLO si el host la ha puesto (pregunta sobre que es LUMEN):
 ; el idioma se decide en el host, la composicion del prompt en el motor.
 I INT'="" S P=P_" QUE ES LUMEN (documento de entrada; esta es la definicion buena):"_INT
 ; el mapa es ORIENTACION: solo viaja con la intro, y no se responde con el
 I INT'="" S P=P_" MAPA (orientacion; NO respondas con esto si hay trozos):"_MAP
 I R'="" S P=P_" TROZOS DEL RESTO DE LA DOCUMENTACION:"_R
 S P=P_" PREGUNTA:"_Q
 S X=$DEVICE("llm:call",P)
 ; Con llm_cb llega el texto pelado; con m_llm_inject, "1^texto"; si cae, "LLM_ERROR: ..."
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X="NADA"
 I X="NADA" S ^VOZ("out")="Sin modelo. Lo que he encontrado: "_$S(R'="":$P(R,$C(10),1),1:"los documentos en foco"),^VOZ("via")="rag-sin-modelo" Q
 ; un modelo flojo a veces DEVUELVE el prompt: se detecta y se declara
 ; ($FIND y no '[' : el operador contiene no funciona en M-Light, da MUNDEF)
 I $F(X,"DOCUMENTOS EN FOCO")!($F(X,"TROZOS DEL RESTO")) S X="NADA"
 I $F(X,"PREGUNTA:") S X="NADA"
 I X="NADA" S ^VOZ("out")="El modelo no ha respondido nada util. Lo que he encontrado: "_$S(R'="":$P(R,$C(10),1),1:"lo que tienes en foco"),^VOZ("via")="eco-del-prompt" Q
 ; --- 4) tono aparte de lo que se pronuncia
 S TONO="neutral"
 I $E(X,1,5)="TONO:" S TONO=$P($P(X,":",2),$C(10),1) S X=$P(X,$C(10),2,99)
 S ^VOZ("tono")=TONO,^VOZ("out")=X
 S ^VOZ("via")=$S(F'="":"foco+modelo",GEN:"mapa+modelo",1:"rag+modelo")
 ; --- 5) memoria del turno
 S H=H_$C(10)_"U: "_Q_$C(10)_"A: "_X
 I $L(H)>1200 S H=$E(H,$L(H)-1199,$L(H))
 S ^VOZ("hist")=H
 Q
