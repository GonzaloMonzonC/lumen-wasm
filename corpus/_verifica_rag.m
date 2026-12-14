; Verificacion del reindice: ¿esta el documento nuevo en ^RAG y cuantos trozos hay?
W "ultimo id: ",$O(^RAG("doc",""),-1),!
W "trozo 5181: ",$E($G(^RAG("doc","docs/architecture/DEMO-DE-VOZ.md#5181","texto")),1,150),!
W "ruta      : ",$G(^RAG("doc","docs/architecture/DEMO-DE-VOZ.md#5181","ruta")),!
W "fuente    : ",$G(^RAG("doc","docs/architecture/DEMO-DE-VOZ.md#5181","fuente")),!
