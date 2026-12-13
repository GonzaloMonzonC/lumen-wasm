VOZ ; Voicebot con la documentacion: regla -> RAG -> modelo
 ; Entrada:  ^VOZ("in")  lo que ha dicho el usuario (ya sin eco)
 ; Salida:   ^VOZ("out") la frase a pronunciar
 ;           ^VOZ("ctx") los trozos que ha encontrado el motor (con [id] y score)
 ;           ^VOZ("via") "regla" o "rag+modelo" o "rag-sin-modelo"
 ;
 ; El motor hace la BUSQUEDA y arma el contexto; el host pone micro, altavoz y
 ; el modelo. Nada de esto necesita un servidor: rag:query funciona en el wasm.
 N Q,R,P,X,PRIMERA
 S Q=$G(^VOZ("in")),^VOZ("via")=""
 K ^VOZ("out"),^VOZ("ctx")
 I Q="" S ^VOZ("out")="No te he oido." Q
 ; --- 1) la regla manda: esto no lo decide un modelo
 I $P(Q,"precio",1)'=Q S ^VOZ("out")="El precio lo fija la regla, no el modelo.",^VOZ("via")="regla" Q
 ; --- 2) el motor busca en la documentacion
 S R=$DEVICE("rag:query",Q,,3,,0)
 S ^VOZ("ctx")=R
 I R="" S ^VOZ("out")="No encuentro eso en la documentacion.",^VOZ("via")="rag-vacio" Q
 ; --- 3) con lo encontrado, se le pide al modelo (y el motor CEDE el turno)
 S P="Responde en una sola frase, en espanol, usando SOLO estos trozos de la documentacion de LUMEN. Si no lo cubren, di que no lo sabes."
 S P=P_" TROZOS:"_R_" PREGUNTA:"_Q
 S X=$DEVICE("llm:call",P)
 ; OJO: con llm_cb el device devuelve el texto pelado; con m_llm_inject devuelve
 ; "1^texto". Se aceptan las dos, o la respuesta llega vacia sin avisar.
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X="NADA"
 S ^VOZ("out")=X
 I X="NADA" S PRIMERA=$P(R,$C(10),1) S ^VOZ("out")="Sin modelo. Lo que he encontrado: "_PRIMERA,^VOZ("via")="rag-sin-modelo" Q
 S ^VOZ("via")="rag+modelo"
 Q
