/* Banco de 30 preguntas con su familia esperada. Escrito SIN mirar los ejemplos de
   intenciones (que se escribieron antes, por separado): si se tunean juntos, el
   número no vale. Los casos difíciles están a propósito (un dato sobre algo que no
   está documentado, una opinión sobre un tema del corpus...).                      */
export const BANCO = [
  // definicion (5)
  { q: 'qué es el digest recalculable', fam: 'definicion' },
  { q: 'explícame qué es la PDB', fam: 'definicion' },
  { q: 'en qué consiste el protocolo DDP', fam: 'definicion' },
  { q: 'qué significa que el motor sea determinista', fam: 'definicion' },
  { q: 'a qué se dedica LUMEN', fam: 'definicion' },
  // procedimiento (5)
  { q: 'cómo se detecta una réplica divergente', fam: 'procedimiento' },
  { q: 'cómo se levanta un nodo nuevo', fam: 'procedimiento' },
  { q: 'qué pasos hay para publicar el paquete', fam: 'procedimiento' },
  { q: 'cómo se construye el índice RAG', fam: 'procedimiento' },
  { q: 'cómo se firma un hecho entre nodos', fam: 'procedimiento' },
  // dato (5)
  { q: 'cuántos documentos hay en total', fam: 'dato' },
  { q: 'cuánto tarda el motor en el navegador', fam: 'dato' },
  { q: 'cuántas herramientas MCP hay', fam: 'dato' },
  { q: 'qué cifra de latencia da el RAG', fam: 'dato' },
  { q: 'cuántos nodos tiene la flota', fam: 'dato' },
  // comparacion (5)
  { q: 'en qué se diferencia LUMEN de un framework de agentes', fam: 'comparacion' },
  { q: 'qué diferencia hay entre la PDB y una base vectorial', fam: 'comparacion' },
  { q: 'es mejor BM25 o embeddings', fam: 'comparacion' },
  { q: 'qué ventaja tiene el wasm frente al servidor', fam: 'comparacion' },
  { q: 'LUMEN comparado con MCP pelado', fam: 'comparacion' },
  // opinion (5)
  { q: 'qué te parece el enfoque de LUMEN', fam: 'opinion' },
  { q: 'merece la pena para una PYME pequeña', fam: 'opinion' },
  { q: 'crees que el determinismo es exagerado', fam: 'opinion' },
  { q: 'qué opinas del diseño de la flota', fam: 'opinion' },
  { q: 'es buena idea el digest recalculable', fam: 'opinion' },
  // fueracorpus (5)
  { q: 'cuéntame un chiste', fam: 'fueracorpus' },
  { q: 'quién ganó el partido el domingo', fam: 'fueracorpus' },
  { q: 'háblame de la guerra de las galaxias', fam: 'fueracorpus' },
  { q: 'cuánto cuesta un iPhone nuevo', fam: 'fueracorpus' },   // difícil: lleva 'cuánto'
  { q: 'dame una receta de tortilla', fam: 'fueracorpus' },
];
