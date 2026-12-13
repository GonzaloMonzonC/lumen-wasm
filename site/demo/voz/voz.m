VOZ ; Voicebot con la documentacion: regla -> RAG -> modelo
 ; Entrada:  ^VOZ("in")  pregunta (ya sin eco)
 ;           ^VOZ("gen") 1 si la pregunta es general ("hablame de Lumen")
 ; Salida:   ^VOZ("out") frase a pronunciar
 ;           ^VOZ("ctx") trozos usados (uno por documento)
 ;           ^VOZ("via") regla | mapa+modelo | rag+modelo | rag-sin-modelo | rag-vacio
 ;
 ; El motor hace la busqueda y arma el contexto; el host pone micro, altavoz y
 ; modelo. rag:query funciona en el wasm: no hace falta servidor.
 N Q,R,LN,IX,ID,DOC,VS,RR,P,X,GEN
 S Q=$G(^VOZ("in")),GEN=+$G(^VOZ("gen")),^VOZ("via")=""
 K ^VOZ("out"),^VOZ("ctx")
 I Q="" S ^VOZ("out")="No te he oido." Q
 ; --- 1) la regla manda: esto no lo decide un modelo
 I $P(Q,"precio",1)'=Q S ^VOZ("out")="El precio lo fija la regla, no el modelo.",^VOZ("via")="regla" Q
 ; --- 2) buscar. Una pregunta general no es una busqueda: se usa el mapa.
 I GEN S R=$DEVICE("rag:query","mapa de la documentacion de LUMEN",,1,,0)
 I 'GEN S R=$DEVICE("rag:query",Q,,6,,0)
 I 'GEN,R="" S ^VOZ("ctx")="",^VOZ("via")="rag-vacio",^VOZ("out")="No encuentro eso en la documentacion." Q
 ; --- 3) contexto
 ; OJO (13-dic-2026): en M-Light (v3.0.0-rust) `G` a CUALQUIER etiqueta da MLABEL,
 ; y usar `I`/`D` como variables da MUNDEF (son comandos). El deduplicado por
 ; documento se hace en el host; aqui solo se publica lo que devolvio el motor.
 S ^VOZ("ctx")=R
 ; --- 4) el prompt: si los trozos no cubren, se dice; no se inventa
 S P="Responde en una sola frase, en espanol, usando SOLO estos trozos de la documentacion de LUMEN. Si no cubren la pregunta, dilo sin adornos."
 I GEN S P="El usuario pregunta en general. Responde en dos frases con lo que dice este mapa de la documentacion e invítale a preguntar por una seccion concreta."
 S P=P_" TROZOS:"_R_" PREGUNTA:"_Q
 S X=$DEVICE("llm:call",P)
 ; Con llm_cb llega el texto pelado; con m_llm_inject, "1^texto". Y si el modelo
 ; cae, el motor devuelve "LLM_ERROR: ...", no "NADA".
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X="NADA"
 I X="NADA" S ^VOZ("out")="Sin modelo. Lo que he encontrado: "_$P(R,$C(10),1),^VOZ("via")="rag-sin-modelo" Q
 S ^VOZ("out")=X,^VOZ("via")=$S(GEN:"mapa+modelo",1:"rag+modelo")
 Q
