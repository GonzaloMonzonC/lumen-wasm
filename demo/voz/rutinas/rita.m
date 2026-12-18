VOZ ; Rita Sandoval, CTO de una startup rival (inventada) — voicebot con documentacion, memoria, tono y FOCO de documentos
 ; Entrada:  ^VOZ("in")      pregunta (ya sin eco)
 ;           ^VOZ("gen")     1 si es pregunta general
 ;           ^VOZ("nt")      cuantos turnos hay en la memoria
 ;           ^VOZ("turno",i,"u") / ("a")  los turnos (los pone el host)
 ;           ^VOZ("focotxt") texto de los documentos EN FOCO (los pone el host)
 ;           ^VOZ("focon")   cuantos documentos hay en foco (para decirlo)
 ; Salida:   ^VOZ("out") · ^VOZ("tono") · ^VOZ("ctx") · ^VOZ("via")  (la memoria la guarda el host)
 ; Opcional: ^VOZ("html") para una tabla, ^VOZ("notaNueva") para aprender,
 ;           y $DEVICE("user:ask","pregunta") para PREGUNTAR al usuario a mitad de
 ;           flujo (abre un modal y espera; el motor deduplica al reanudar).
 ;
 ; Limites del motor (medidos): G a etiqueta=MLABEL · F con cuerpo en la misma
 ; linea da UNA vuelta (usa bloque D) · el operador [ da MUNDEF (usa $FIND) ·
 ; I, D y K no valen como variables · tras una cesion se re-ejecuta el prologo.
 N Q,R,H,F,NF,P,X,GEN,TONO,MAP,INT,NT,I2,HH,AJS,FS,K2,HH2,NI,I3,NN,KX,W,NW,UU,SC,ESC,MX,NC,PW,PRE,RESTO,P2,LARGO,FORMATO,PASO,DOM,DOMQ,OPIN,QM,ANA,CT,RC,AV,QX,RR,LI,IXX,PS,EE,MUL,BK,JJ,IDL,BAS,F0,E0,H0,NQT,PT,KK,SB,RSB,KZ,DUP,NQ2,KZ2,R2,QM2,LISTA,LQ,CLQ,CLQL,CLS,RL,NLD,LJ,LW
 S Q=$G(^VOZ("in")),GEN=+$G(^VOZ("gen")),H="",NT=+$G(^VOZ("nt"))
 ; ANA: la pregunta se apoya en lo anterior (anfora, o corta) -> puede viajar el historial
 ; CT : cambiemos de tema -> el historial NO viaja (contaminaba la respuesta, 17-dic)
 S ANA=+$G(^VOZ("anafora")),CT=+$G(^VOZ("cambiatema"))
 ; DOM=1 si la pregunta va de LUMEN. Solo sirve para decidir si se avisa en voz alta
 ; de que algo no esta documentado: en charla ese aviso sobra (medido, 14-dic).
 S DOM=+$G(^VOZ("dominio")),DOMQ=+$G(^VOZ("dominioq"))
 ; (el historial se compone mas abajo, con PUNTUACION y tope de 4 turnos:
 ; aqui se construia una primera version que se tiraba, y confundia al leerlo)
 S F=$G(^VOZ("focotxt")),NF=+$G(^VOZ("focon")),INT=$G(^VOZ("intro"))
 ; espacio propio: lo que la rutina aprendio en turnos anteriores
 S NI=+$G(^VOZ("nNotas")),NN=""
 S I3=NI-3 S:I3<1 I3=1
 I NI>0 D
 . F HH=I3:1:NI D
 . . S NN=NN_$C(10)_"- "_$G(^VOZ("nota",HH))
 S ^VOZ("via")="",MAP="",P=""   ; NEW deja sin definir: usar MAP sin valor es MUNDEF
 K ^VOZ("out"),^VOZ("ctx"),^VOZ("tono"),^VOZ("aviso")
 I Q="" S ^VOZ("out")="No te he oido." Q
 ; --- 1) la regla manda: esto no lo decide un modelo
 I $P(Q,"precio",1)'=Q S ^VOZ("out")="El precio lo fija la regla, no el modelo.",^VOZ("via")="regla",^VOZ("tono")="serio" Q
 ; --- 2) buscar: el foco manda, luego el mapa o el corpus
 ; SIEMPRE se busca la PREGUNTA (no el mapa): asi se sabe si el tema esta o no.
 ; "hablame de un chiste" se marca general por el verbo "hablame"; si se buscara el
 ; mapa, R nunca estaria vacio y el chiste acababa en el modelo (y en su eco).
 ; --- 1b) OPINION sobre LUMEN: sin trozos. La busqueda trae avisos tecnicos viejos
 ; (estudios de noviembre, ADR) y el modelo los lee como estado de hoy -> veredicto
 ; exagerado. Aqui responde la persona, con su criterio, y solo si preguntan eso.
 S QM=$TR(Q,"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ")
 S OPIN=0
 I $F(QM,"TE PARECE")!($F(QM,"QUE OPINAS"))!($F(QM,"QUE PIENSAS")) S OPIN=1
 I OPIN S R="",DOMQ=0,GEN=0
 ; --- 2bis) BUSCAR (17-dic): (b) si la pregunta pide estado, la consulta se amplia
 ; con vocabulario de estado; (c) k=8 y re-rank por estado del trozo (vigente 1.10,
 ; aceptada 1.05, propuesta 0.85); (a) cada trozo viaja con la CABECERA de su
 ; documento (fecha/estado + nota de actualizacion), que manda si el cuerpo se
 ; contradice. Medido: la #26 de Zalo decia "P0-2 sigue en fase de diseno" porque
 ; el top-4 no traia p0-2-resultado; con la cabecera del diseno, que ya dice
 ; "implementado y probado despues", deja de decirlo.
 I 'OPIN S QX=Q
 ; (b) ACOTADA (medido 17-dic): con la expansion sin tope el banco aguanta pero
 ; preguntas reales empeoran (#24 smith: el roadmap salia del top-4; #2 astrid).
 ; Solo se expande si la pregunta es corta (<=90) y pide estado de una pieza.
 I 'OPIN,$L(Q)<=90,$F(QM,"IMPLEMENTAD")!($F(QM,"PROPUEST")) S QX=Q_" estado implementado verificado vigente propuesta"
 ; 19-dic-2026 (ADR-010 D4): IDENTIFICADOR GENERICO. Si la pregunta nombra algo que
 ; esta en el id de un documento (ADR-002, P0-2, split-brain, telemetria...), la
 ; consulta se FILTRA a esos documentos: dentro del id sale el trozo que toca.
 ; Prueba con tokens "que parecen nombre": con digito/guion (SOLO'=""), o de 6+ letras.
 ; El filtro es por prefijo de id y admite varios con "|" (FiltroRag del host).
 ; Maximo 4 docs; si el token salpica a mas (p.ej. "documentos"), no filtra.
 S FILAD=""
 I 'OPIN K ^TMPVOZ("dch")
 I 'OPIN S RDC=$DEVICE("rag:docs")
 I 'OPIN F LK=2:1:140 S LI=$P(RDC,$C(10),LK),IDD=$P($P(LI,"— ",2)," · ",1) I IDD'="" S ^TMPVOZ("dch",LK)=IDD
 I 'OPIN F FJ=1:1:14 D
 . S FW=$TR($P(QX," ",FJ),"?,.;:¡!¿""''()","")
 . I $L(FW)>=3 D
 . . S FWL=$TR(FW,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz"),SOLO=$TR(FWL,"abcdefghijklmnopqrstuvwxyz","")
 . . I SOLO'=""!($L(FWL)>=6) D
 . . . S NF=0,FOUND=""
 . . . F LK=2:1:140 D
 . . . . S IDD=$G(^TMPVOZ("dch",LK))
 . . . . I IDD'="",$F(IDD,FWL)>0 S FOUND=$S(FOUND="":IDD,1:FOUND_"|"_IDD),NF=NF+1
 . . . I NF>=1,NF<=4,FILAD="" S FILAD=FOUND
 ; 19-dic-2026 (ADR-011): INTENCION CAMBIOS. Si la pregunta habla de cambios/historial/
 ; commits/versiones, se busca en el indice de cambios (ids cambios/<repo>/<hash>#0) y
 ; en cualquier otro caso se EXCLUYE con "-cambios/" (FiltroRag): asi los dos indices
 ; viven en el mismo corpus.json pero NO se mezclan en la recuperacion.
 S CAMB=0,QCU=$TR(QX,"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ")
 I $F(QCU,"CAMBIO")!$F(QCU,"HISTORIAL")!$F(QCU,"COMMIT")!$F(QCU,"VERSION")!$F(QCU,"SE TOC") S CAMB=1
 I CAMB S FILAD="cambios/"
 I 'CAMB S FILAD=$S(FILAD="":"-cambios/",1:FILAD_",-cambios/")
 I 'OPIN S RR=$DEVICE("rag:query",QX,,"8",FILAD,"0"),R=""
 I 'OPIN K ^TMPVOZ
 I 'OPIN F JJ=1:1:8 D
 . S LI=$P(RR,$C(10),JJ)
 . S IXX=$P($P(LI,"[",2),"]",1)
 . S ^TMPVOZ(JJ,"v")=-1
 . I IXX'="" D
 . . S PS=+$P($P(LI,"(s=",2),")",1),EE=$G(^RAG("meta",IXX,"e")),MUL=1
 . . I EE="vigente" S MUL=1.1
 . . I EE="aceptada" S MUL=1.05
 . . I EE="propuesta" S MUL=0.85
 . . S ^TMPVOZ(JJ,"v")=PS*MUL,^TMPVOZ(JJ,"l")=LI
 ; --- 2bis-bis) SUBCONSULTAS POR PARTES (19-dic): pregunta compuesta tipo
 ; "explica la arquitectura, y los ADR-0xx" se parte por comas y por " y "; cada
 ; parte se busca sola y su mejor trozo entra con plaza reservada (v=99.. en el
 ; pool: MEJOR lo saca primero). Medido: la consulta entera NO traia ningun ADR
 ; (el ruido de "explica la..." hundia "ADR"); la parte "los ADR-0xx" sola trae
 ; 6 ADR en el top-8.
 I 'OPIN K ^TMPVOZ("cu"),QSUB
 I 'OPIN S NQT=0
 I 'OPIN F KJ=1:1:$L(QX,",") D
 . S PT=$P(QX,",",KJ)
 . F KK=1:1:$L(PT," y ") D
 . . S SB=$P(PT," y ",KK)
 . . I $L(SB)>5,NQT<3 S NQT=NQT+1,QSUB(NQT)=SB
 I 'OPIN F KJ=1:1:NQT D
 . S RSB=$DEVICE("rag:query",QSUB(KJ),,"2","-cambios/","0")
 . S LI=$P(RSB,$C(10),1)
 . S IXX=$P($P(LI,"[",2),"]",1)
 . I IXX'="" D
 . . S KZ2=0
 . . F KZ=1:1:11 I $P($P($G(^TMPVOZ(KZ,"l")),"[",2),"]",1)=IXX S KZ2=KZ
 . . I KZ2>0 S ^TMPVOZ(KZ2,"v")=99-KJ
 . . I KZ2=0 S NQ2=8+KJ,^TMPVOZ(NQ2,"v")=99-KJ,^TMPVOZ(NQ2,"l")=LI
 I 'OPIN F JJ=1:1:4 D
 . S BK=$$MEJOR^VOZ
 . S LI=""
 . I BK'="" S LI=$G(^TMPVOZ(BK,"l")),^TMPVOZ(BK,"v")=-1
 . I LI'="" D
 . . S IXX=$P($P(LI,"[",2),"]",1),BAS=$P(IXX,"#",1)
 . . S IDL=BAS_"#0"
 . . S H0=$G(^RAG("doc",IDL,"texto"))
 . . S F0=$G(^RAG("meta",IXX,"f")),E0=$G(^RAG("meta",IXX,"e"))
 . . S H0=$TR($TR(H0,$C(10)," "),$C(13)," ")
 . . S R=R_$C(10)_LI_" · CABECERA ["_F0_" "_E0_"]: "_$E(H0,1,340)
 ; --- 2bis-ter) LISTA (19-dic): "haz una lista ... de que habla cada uno"
 ; El top-4 no da una familia entera. Si la pregunta pide lista: se limpia la
 ; primera parte de palabras de relleno (hablame, los, doc...) para quedarse con
 ; el TEMA ("ADR"), se busca con k=32 y se anade UN TROZO POR DOCUMENTO distinto
 ; cuyo slug lleva el tema (hasta 8), con su CABECERA.
 S QM2=$TR(Q,"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ")
 S LISTA=0
 I $F(QM2,"LISTA")!($F(QM2,"ENUMERA"))!($F(QM2,"CADA UNO")) S LISTA=1
 I 'OPIN,LISTA D
 . K ^TMPVOZ("vt")
 . S LQ=$P(QX,",",1),CLQ=""
 . F LJ=1:1:12 D
 . . S LW=$TR($P(LQ," ",LJ),"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ")
 . . I $L(LW)>2,'$$PARADA^VOZ(LW) S CLQ=$S(CLQ="":LW,1:CLQ_" "_LW)
 . I CLQ="" S CLQ=LQ
 . S CLQL=$TR(CLQ,"ABCDEFGHIJKLMNOPQRSTUVWXYZ","abcdefghijklmnopqrstuvwxyz"),CLS=$E(CLQL,1,6),NLD=0
 . S RL=$DEVICE("rag:query",CLQ,,"32",CLS_",-cambios/","0")
 . F LJ=1:1:32 D
 . . S LI=$P(RL,$C(10),LJ)
 . . S IXX=$P($P(LI,"[",2),"]",1)
 . . S BAS=$P(IXX,"#",1)
 . . I IXX'="",$F(BAS,CLS)>0,$G(^TMPVOZ("vt",BAS))="",$F(R,"["_BAS_"#")=0,NLD<12 D
 . . . S ^TMPVOZ("vt",BAS)=1,NLD=NLD+1
 . . . S IDL=BAS_"#0"
 . . . S H0=$G(^RAG("doc",IDL,"texto"))
 . . . S F0=$G(^RAG("meta",IXX,"f")),E0=$G(^RAG("meta",IXX,"e"))
 . . . S H0=$TR($TR(H0,$C(10)," "),$C(13)," ")
 . . . S R=R_$C(10)_LI_" · CABECERA ["_F0_" "_E0_"]: "_$E(H0,1,340)
 ; --- 2a) QUE HACER CUANDO NO HAY TROZOS -------------------------------------
 ; Se probaron tres caminos y dos salieron mal (medido, 14-dic):
 ;   · rama por vocabulario ("si dice lumen -> no esta documentado"): seca, y el
 ;     modelo ademas confundia LUMEN con el microframework de PHP;
 ;   · umbral de puntuacion 0.60: PEOR (27/47) — preguntas que SI tienen material
 ;     ("cuanta ram necesita") se iban a "sin documentar";
 ;   · lo que hay: UNA sola llamada con los trozos que haya, y el prompt autoriza
 ;     a decir en una frase que eso no esta en la documentacion y a CONTESTAR
 ;     despues por cuenta propia. 37/47 y todas contestan. La fase se marca
 ;     SINDOC cuando no hubo trozos, para no anunciar "lo he encontrado" en falso.
 ; general: el mapa como material (ya sabemos que algo hay)
 ; GEN (pregunta "general" por el verbo hablame/explica; el host la marca cuando
 ; quedan <=2 palabras utiles). 19-dic: "hablame de los doc ADR" caia aqui y la
 ; rutina TIRABA el top-4 para poner el mapa -> "el mapa no tiene seccion de ADR".
 ; Ahora: si la pregunta trae trozos propios (R2), se responde como pregunta
 ; normal (esos trozos + el mapa de apoyo al final); el mapa solo manda cuando no
 ; trajo nada (charla: "hablame de un chiste" -> rag:query da 0 trozos).
 I GEN S R2=R,MAP=$DEVICE("rag:query","mapa de la documentacion de LUMEN",,1,,0),R=MAP
 I GEN,R2'="" S R=R2_$C(10)_MAP,GEN=0
 S ^VOZ("ctx")=R
; --- ALGORITMO (Rita): segunda busqueda con lentes de fallo (adversarial) ---
 ; Ademas de la busqueda normal se piden 3 trozos con vocabulario de fallo/limite para
 ; encontrar lo que juega en contra. Van pegados a los demas TROZOS: si no hay nada, el
 ; prompt de Rita lo dice.
 I 'OPIN S RC=$DEVICE("rag:query",Q_" no implementado pendiente limite falta fallo debilidad",,3,,0)
 I 'OPIN,RC'="" S R=R_$C(10)_RC,^VOZ("ctx")=R
 I 'OPIN,RC'="" S AV=$L(RC,$C(10))
 I 'OPIN,AV>0,$G(^VOZ("aviso"))="" S ^VOZ("aviso")="2a busqueda de fallo: +"_AV_" trozo(s)"

 ; --- 2b) el foco caduca por PERTINENCIA, no por tiempo: si ninguno de los
 ; documentos en foco aparece en los trozos de ESTA pregunta, se aparta para este
 ; turno (no se borra: sigue ahi para la proxima). Antes viajaban 4 documentos de
 ; ayer en cada pregunta y secuestraban la respuesta.
 S AJS=0
 I NF>0,R'="" D
 . S FS=$G(^VOZ("focoslugs")),AJS=1
 . F K2=1:1:$L(FS,"|") D
 . . S HH2=$P(FS,"|",K2)
 . . I $F(R,HH2) S AJS=0
 I AJS S F="",^VOZ("aviso")="Los documentos en foco no tienen que ver con esta pregunta: se han apartado para este turno."
 ; --- 2c) MEMORIA CON PUNTUACION (13-dic) ---------------------------------
 ; No todo el historial sirve para la pregunta de ahora. Si de repente hablamos de
 ; flores, viajan los turnos de flores; el resto no arrastra la conversacion de ayer
 ; (era el fallo de contestar "PDB vs SQL" con el historial de antes).
 ; Se toman los turnos que PUNTUAN (comparten palabra con la pregunta) + los 2
 ; ultimos, con tope de 4. Sin subindices calculados: S A(A(0))=x da MUNDEF (medido).
 ; 17-dic: los 2 ultimos SIN puntuar solo si ANA=1 (seguimiento/anfora); si no comparten
 ; palabras y no es seguimiento no viaja historial (cambio de tema); CT=1 lo vacia todo.
 K PW,SC S H="",NW=0,NC=0,MX=0
 I CT=0 D
 . F KX=1:1:10 D
 . . S W=$P(Q," ",KX)
 . . I $L(W)>4 S NW=NW+1,PW(NW)=W
 . F HH=1:1:NT D
 . . S SC(HH)=0,UU=$G(^VOZ("turno",HH,"u"))_" "_$G(^VOZ("turno",HH,"a"))
 . . F KX=1:1:NW I $F(UU,PW(KX)) S SC(HH)=$G(SC(HH))+1
 . F HH=1:1:NT I $G(SC(HH))>MX S MX=$G(SC(HH))
 . F HH=1:1:NT D
 . . S ESC=0
 . . I MX>0,$G(SC(HH))>=MX S ESC=1
 . . I ANA,HH>=(NT-1) S ESC=1
 . . I ESC,NC<4 S NC=NC+1,H=H_$C(10)_"U: "_$G(^VOZ("turno",HH,"u"))_$C(10)_"A: "_$G(^VOZ("turno",HH,"a"))
 ; --- 3) el prompt: foco primero, luego memoria y trozos
 ; LONGITUD: la decide el host (^VOZ("largo"): corta / normal / extensa) y aqui
 ; solo se traduce a instruccion. No se recorta el contenido, se pide el formato.
 S LARGO=$G(^VOZ("largo")),FORMATO="Responde en espanol en 3 a 6 frases, en prosa seguida y sin titulos ni etiquetas (nada de 'Que es:' ni 'Como funciona:')"
 I LARGO="corta" S FORMATO="Responde en espanol en una o dos frases cortas (maximo 350 caracteres), directo y sin rodeos"
 I LARGO="extensa" S FORMATO="Responde en espanol con detalle: apunta a 8 a 12 frases, con apartados cortos si ayuda en prosa ordenada y SIN titulos ni etiquetas (nada de 'Que es:' ni 'Como funciona:'). NO pases de 12 frases y NO rellenes con generalidades: si el material no da para 8, escribe las que den (minimo 5) y dilo en una frase, sin inventar"
 S P=FORMATO_". Usa los TROZOS y di con ellos que es, como funciona y para que sirve, con las cifras que aparezcan. CONTESTA con lo que digan los TROZOS aunque sea parcial: si mencionan el tema, responde con eso. No inventes cifras, datos ni nombres de LUMEN, y no confundas LUMEN con el microframework de PHP: LUMEN aqui es el motor cognitivo con PDB, M-Light y MVM. Cuando cites LITERALMENTE una frase de los TROZOS o del FOCO, ponla entre comillas angulares «» (asi se lee con otra voz y se distingue lo citado de lo tuyo)."
 S P=P_"Eres Rita Sandoval, directora tecnica de una startup rival (persona inventada): tu trabajo es ver por donde se rompe el juguete. Ademas de la busqueda normal recibes TROZOS EXTRA buscados con lentes de fallo (no implementado, pendiente, limite, falta): di que juega en contra CON CITA; si no hay nada en contra, dilo. No inventas. Responde SIEMPRE solo con HTML minimo: empieza directamente por <table> (sin <script>, sin estilos y sin texto fuera de la tabla) con una fila por punto o limite que juega en contra y dos columnas: lo que juega en contra, y la cita o fuente; si no hay nada en contra, una sola fila que lo diga."
 ; El aviso de "eso no esta documentado" SOLO cuando la pregunta va del dominio y no
 ; hay material. En charla (un insulto, la capital de Francia) sobraba: el chip ya lo
 ; dice en pantalla y el aviso repetido suena a disco rayado.
 I DOM=1 S P=P_" Si los TROZOS no cubren la pregunta (o no hay), di en UNA frase que eso no esta en la documentacion de LUMEN y despues CONTESTA igualmente por tu cuenta, con criterio."
 I DOM=0 S P=P_" Si no hay TROZOS que la cubran, contesta por tu cuenta con naturalidad, SIN avisar de que falta documentacion: ya se ve en pantalla. NO moralices ni des lecciones ni advertencias: si te piden ejemplos, insultos, chistes o algo creativo, DALOS tal cual, con gracia y sin sermonear. La unica linea que no cruzas: contenido sexual explicito, odio real contra un colectivo, o instrucciones para hacer dano a alguien. Y no inventes datos, cifras ni definiciones de LUMEN ni de sus piezas: si no lo sabes, di que no consta."
 I GEN S P="El usuario pregunta en general. Responde con el DOCUMENTO DE ENTRADA y el MAPA ("_FORMATO_"), e invitale a preguntar por una seccion concreta."
 I F'="" S P=P_" El usuario ha puesto en FOCO estos documentos: BASE la respuesta en ellos (citalos por su titulo), desarrollala y usa los trozos solo para completar. Si el foco no cubre la pregunta, dilo en una frase."
 S P=P_" Empieza SIEMPRE con una linea con exactamente este formato: TONO: neutral (o entusiasta, o serio, o duda). Despues, la respuesta."
 I $F($TR(Q,"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ"),"TABLA")!($F($TR(Q,"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ"),"COMPARATIVA"))!($F($TR(Q,"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ"),"COMPARA")) S P=P_" El usuario pide comparar: responde SOLO con HTML minimo empezando por <table> (o <ul>), sin texto fuera del HTML y sin scripts."
 I F'="" S P=P_" DOCUMENTOS EN FOCO ("_NF_"):"_F
 I H'="" S P=P_" HISTORIAL DE LA CONVERSACION (usalo si la pregunta se refiere a algo ya dicho):"_H
 I NN'="" S P=P_" LO QUE HAS APRENDIDO en turnos anteriores (usalo para responder mejor):"_NN
 ; la intro llega SOLO si el host la ha puesto (pregunta sobre que es LUMEN):
 ; el idioma se decide en el host, la composicion del prompt en el motor.
 I INT'="" S P=P_" QUE ES LUMEN (documento de entrada; esta es la definicion buena):"_INT
 ; el mapa es ORIENTACION: solo viaja con la intro, y no se responde con el
 I INT'="" S P=P_" MAPA (orientacion; NO respondas con esto si hay trozos):"_MAP
 I R'="" S P=P_" LOS TROZOS SON MATERIAL FUENTE, NO EL ESTADO DE HOY: un estudio, ADR, propuesta o documento de fecha antigua lo puede decir de entonces, no de ahora. Si el trozo trae una fecha (23-nov, 24-nov, etc.) no la presentes como actual: di cuando se escribio. Y si un trozo dice que algo estaba sin terminar, es el estado que decia el documento en su fecha; no lo generalices a todo LUMEN ni a todo el producto: no digas que una fase esta a medias ni que el corpus se pierde. Responde solo a la pregunta, sin inventar un juicio del proyecto a partir de una nota tecnica."
 I R'="" S P=P_" Cada TROZO lleva delante [fecha estado], p.ej. [2026-10-19 aceptada]: si dos trozos se contradicen sobre lo mismo, MANDA el de fecha mas reciente; lo marcado propuesta/diseno/estudio (o un ADR solo aceptada) es lo que se decia en su fecha, no el estado de hoy; no afirmes que algo no esta implementado con un trozo antiguo si otro mas reciente dice que ya esta."
I R'="" S P=P_" Si un trozo lleva «CABECERA», esa es la cabecera ACTUAL de su documento (fecha, estado y notas de actualizacion): si el cuerpo del trozo la contradice, manda la CABECERA."
 I R'="" S P=P_" TROZOS DEL RESTO DE LA DOCUMENTACION:"_R
 I OPIN S P=P_" Es una pregunta de OPINION sobre LUMEN: contesta con tu criterio de persona, en 3 a 5 frases, sin repasar fases ni listar fallos como si fuera un informe. No afirmes estados del proyecto: no tienes datos de hoy. Si te piden opinion, dala; si es una pregunta tecnica, contesta eso."
 S P=P_" PREGUNTA:"_Q
 ; marca de fase: la pagina la lee para decir en que estamos y la quita
 ; sin trozos NO se dice "lo he encontrado": la pagina anuncia la fase y mentia.
 S PASO="DOCS"
 ; sin trozos: si la pregunta va del dominio se avisa (SINDOC); si es charla, NO se
 ; avisa de nada (el chip lo dice) -> fase CHARLA, con frases neutras.
 ; la FASE mira la pregunta SOLA (DOMQ): 'si te insulto en mexicano' tras una pregunta
 ; tecnica hereda el dominio (y el aviso, por seguridad), pero no debe decir 'no lo he
 ; encontrado escrito' — eso es de dominio y aqui suena a reproche.
 I R="",DOMQ=1 S PASO="SINDOC"
 I R="",DOMQ=0 S PASO="CHARLA"
 ; En CHARLA la fase es SIEMPRE charla, aunque rag:query devuelva algo: devuelve casi
 ; siempre, y su puntuacion ABSOLUTA no es comparable entre preguntas (medido: a "un
 ; chiste malo de informaticos" le da 1.05 con un trozo de "hecho de conflicto").
 ; Un umbral aqui volveria a fallar como fallo el 0.6 en la respuesta. Solo cambia la
 ; frase que se dice mientras piensa, no la respuesta.
 I DOMQ=0 S PASO="CHARLA"
 S X=$DEVICE("llm:call","[PASO:"_PASO_"]"_P)
 ; Con llm_cb llega el texto pelado; con m_llm_inject, "1^texto"; si cae, "LLM_ERROR: ..."
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X="NADA"
 I X="NADA" S ^VOZ("out")="Sin modelo ahora mismo. Te dejo abajo lo que he encontrado en la documentacion.",^VOZ("via")="rag-sin-modelo" Q
 ; un modelo flojo a veces DEVUELVE el prompt: se detecta y se declara
 ; ($FIND y no '[' : el operador contiene no funciona en M-Light, da MUNDEF)
 I $F(X,"DOCUMENTOS EN FOCO")!($F(X,"TROZOS DEL RESTO"))!($F(X,"HISTORIAL DE LA CONVERSACION"))!($F(X,"QUE ES LUMEN (")) S X="NADA"
 I $F(X,"PREGUNTA:") S X="NADA"
 ; si el modelo devuelve el prompt (le pasa al gratuito), UN reintento compacto:
 ; sin instrucciones largas, solo pregunta + trozos. Es otro paso llm mas y el
 ; motor deduplica, asi que no cuesta si no hace falta.
 I X="NADA" D
 . S P2="[PASO:REINTENTO]Responde solo a la pregunta usando estos trozos. "_FORMATO_". No repitas instrucciones. PREGUNTA:"_Q_" TROZOS:"_R
 . S X=$DEVICE("llm:call",P2)
 . I $E(X,1,2)="1^" S X=$P(X,"^",2)
 . I $E(X,1,9)="LLM_ERROR" S X="NADA"
 . I $F(X,"TROZOS:")!($F(X,"PREGUNTA:"))!($F(X,"No repitas instrucciones")) S X="NADA"
 I X="NADA" S ^VOZ("out")="El modelo no ha respondido nada util (ha devuelto el prompt). Abajo tienes los documentos que he encontrado.",^VOZ("via")="eco-del-prompt" Q
 ; el modelo gratuito a veces arranca repitiendo la etiqueta del prompt ("TROZOS:")
 I $E(X,1,7)="TROZOS:" S X=$P(X,":",2,99)
 I $E(X,1,9)="PREGUNTA:" S X=$P(X,":",2,99)
 I $E(X,1,10)="RESPUESTA:" S X=$P(X,":",2,99)
 ; --- 4) tono aparte de lo que se pronuncia
 ; El modelo escribe el tono como le da la gana: "TONO:", "Tono:", "tono :".
 ; Con $E(X,1,5)="TONO:" solo se quitaba en mayusculas exactas y el prefijo se
 ; colaba en la respuesta ("Tono: Neutral ..."). Ahora se compara en mayusculas
 ; con $TR (medido: $ZCVT/$ZCONVERT NO existen en M-Light, dan MFUNCTION).
 S TONO="neutral",PRE=""
 S PRE=$TR($TR($P(X,":",1)," ",""),"abcdefghijklmnopqrstuvwxyz","ABCDEFGHIJKLMNOPQRSTUVWXYZ")
 I PRE="TONO",$L(PRE)<9 D
 . S TONO=$TR($P($P(X,":",2),$C(10),1)," ","")
 . S RESTO=$P(X,$C(10),2,99)
 . S X=RESTO
 ; --- ALGORITMO (tabla): la respuesta va como TABLA HTML; la pinta la pagina ---
 ; Si el modelo se va de inicio (texto antes de la tabla) se recorta: la respuesta
 ; empieza en <table> para que el host la recoja en ^VOZ("html") (iframe enjaulado,
 ; lista blanca: tablas, listas y texto).
 I $F(X,"<table") S X="<table"_$P(X,"<table",2)
; --- 4b) HTML: la rutina puede devolver una tabla/comparativa para la pagina ----
 ; Si el modelo contesta con HTML (empieza por '<'), va a ^VOZ("html") y se pinta
 ; en la pagina dentro de un iframe enjaulado (sin scripts). Se dice una frase corta
 ; para que la voz no lea etiquetas.                                              */
 I $E(X,1,1)="<" S ^VOZ("html")=X,^VOZ("out")="Te lo enseño en una tabla.",^VOZ("tono")=TONO,^VOZ("via")=$S(F'="":"foco+modelo",GEN:"mapa+modelo",1:"rag+modelo") Q
 S ^VOZ("tono")=TONO,^VOZ("out")=X
 ; El chip dice DE DONDE VINO EL MATERIAL, no lo que el modelo escribio: si no hubo
 ; trozos, "sin-documentar" (es un hecho); si los hubo, de donde salieron. Antes se
 ; miraba el texto de la respuesta, y el modelo menciona "no esta en la documentacion"
 ; como matiz incluso cuando contesta con los trozos: etiquetaba mal todo.
 S ^VOZ("via")=$S(R="":"sin-documentar",F'="":"foco+modelo",GEN:"mapa+modelo",1:"rag+modelo")
 I OPIN S ^VOZ("via")="opinion"
 ; --- 5) la memoria la guarda el host: aqui solo se LEE (turnos, no un bloque)
 Q

MEJOR() ; indice del candidato con ^TMPVOZ(k,"v") mayor; "" si no queda
 N K,B,MX
 S MX=0,B=""
 F K=1:1:11 D
 . I $G(^TMPVOZ(K,"v"))>MX S MX=$G(^TMPVOZ(K,"v")),B=K
 Q B

PARADA(W) ; 1 si la palabra es de relleno (la consulta de TEMA en las listas)
 I $F(",HABLAME,CUENTAME,EXPLICA,EXPLICAME,RESUME,RESUMEME,DIME,DESCRIBE,SOBRE,DE,DEL,LA,EL,LOS,LAS,UN,UNA,QUE,CUAL,CUALES,CADA,UNO,ME,DICES,HAZ,HAZME,ES,SON,DOC,DOCS,DOCUMENTO,DOCUMENTOS,ESO,ESTE,ESTA,HAY,EN,CON,PARA,POR,LISTA,LISTADO,",","_W_",")>0 Q 1
 Q 0
