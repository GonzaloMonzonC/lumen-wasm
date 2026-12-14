INF ; Sintesis narrativa del acta de la conversacion (los numeros los calcula el JS; aqui solo se redacta)
 ; Entrada: ^INF("datos")      agregados del registro en texto (los pone la pagina)
 ; Salida:  ^INF("sintesis")   texto redactado por el modelo
 ;          ^INF("via")         "modelo" | "sin-modelo" | "vacio"
 ; El prompt prohibe inventar cifras, documentos o citas: solo lo que venga en DATOS.
 I $G(^INF("datos"))="" S ^INF("sintesis")="No hay datos del registro que sintetizar.",^INF("via")="vacio" Q
 S P="Eres quien redacta el acta de una sesion de preguntas a un asistente de documentacion. Abajo van los datos exactos, calculados por la pagina: no inventes cifras, documentos ni citas que no aparezcan ahi. Escribe en espanol, sin markdown ni listas, entre 110 y 170 palabras, tono sobrio, en tercera persona: 1) cuantos turnos hubo y por que via se contesto; 2) que documentos se citaron mas y cuantas veces; 3) que incidencias hubo o que quedo sin documentar; 4) la latencia solo si aporta algo. Si algun dato no esta en la lista, no lo menciones ni lo estimes. DATOS: "_$G(^INF("datos"))
 S X=$DEVICE("llm:call",P)
 ; con callback llega el texto pelado; si el device contesta 1^texto, se quita el prefijo
 I $E(X,1,2)="1^" S X=$P(X,"^",2)
 I $E(X,1,9)="LLM_ERROR" S X=""
 I X="" S ^INF("sintesis")="El modelo no ha respondido (cadena ocupada o sin cuota). El informe determinista de arriba sigue siendo valido.",^INF("via")="sin-modelo" Q
 S ^INF("sintesis")=X,^INF("via")="modelo"
 Q
