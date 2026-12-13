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
 N Q,R,H,F,NF,P,X,GEN,TONO
 S Q=$G(^VOZ("in")),GEN=+$G(^VOZ("gen")),H=$G(^VOZ("hist"))
 S F=$G(^VOZ("focotxt")),NF=+$G(^VOZ("focon"))
 S ^VOZ("via")=""
 K ^VOZ("out"),^VOZ("ctx"),^VOZ("tono")
 I Q="" S ^VOZ("out")="No te he oido." Q
 ; --- 1) la regla manda: esto no lo decide un modelo
 I $P(Q,"precio",1)'=Q S ^VOZ("out")="El precio lo fija la regla, no el modelo.",^VOZ("via")="regla",^VOZ("tono")="serio",^VOZ("hist")=H_$C(10)_"U: "_Q_$C(10)_"A: "_^VOZ("out") Q
 ; --- 2) buscar: el foco manda, luego el mapa o el corpus
 I GEN S R=$DEVICE("rag:query","mapa de la documentacion de LUMEN",,1,,0)
 I 'GEN S R=$DEVICE("rag:query",Q,,4,,0)
 I 'GEN,R="",F="" S ^VOZ("ctx")="",^VOZ("via")="rag-vacio",^VOZ("out")="No encuentro eso en la documentacion." Q
 S ^VOZ("ctx")=R
 ; --- 3) el prompt: foco primero, luego memoria y trozos
 S P="Responde en espanol, en una o dos frases, usando SOLO el material de abajo. Si no cubre la pregunta, dilo sin adornos."
 I GEN S P="El usuario pregunta en general. Responde en dos frases con lo que dice el mapa de la documentacion e invítale a preguntar por una seccion concreta."
 I F'="" S P=P_" El usuario ha puesto en FOCO estos documentos: responde con ellos primero; si no cubren la pregunta, usa los trozos y dilo."
 S P=P_" Empieza SIEMPRE con una linea con exactamente este formato: TONO: neutral (o entusiasta, o serio, o duda). Despues, la respuesta."
 I F'="" S P=P_" DOCUMENTOS EN FOCO ("_NF_"):"_F
 I H'="" S P=P_" HISTORIAL DE LA CONVERSACION (usalo si la pregunta se refiere a algo ya dicho):"_H
 I R'="" S P=P_" TROZOS DEL RESTO DE LA DOCUMENTACION:"_R
 S P=P_" PREGUNTA:"_Q
 S X=$DEVICE("llm:call",P)
 ; Con llm_cb llega el texto pelado; con m_llm_inject, "1^texto"; si cae, "LLM_ERROR: ..."
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X="NADA"
 I X="NADA" S ^VOZ("out")="Sin modelo. Lo que he encontrado: "_$S(R'="":$P(R,$C(10),1),1:"los documentos en foco"),^VOZ("via")="rag-sin-modelo" Q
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
