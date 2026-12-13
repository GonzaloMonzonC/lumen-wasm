/* Banco de CONTENIDO: cada pregunta con el documento donde está la respuesta y un
   dato literal que debe aparecer. Los datos están VERIFICADOS en el corpus (grep
   previo), no inventados: si el motor no los trae, el fallo es del corpus o del
   índice, no del banco.                                                        */
export const BANCO = [
  { q: 'qué es un digest recalculable', doc: 'protocol/digest-recalculable', dato: 'recalcular' },
  { q: 'cuánto tarda el motor en el navegador', doc: 'architecture/que-es-lumen', dato: '11 ms' },
  { q: 'cuánto acelera tener índice en el RAG', doc: 'architecture/rag-rendimiento', dato: '283', alt: ['architecture/que-es-lumen'] },
  { q: 'cuántos devices tiene el motor', doc: 'protocol/devices-catalogo', dato: '92' },
  { q: 'qué es un hecho de conflicto', doc: 'protocol/hecho-de-conflicto', dato: 'conflicto' },
  { q: 'cómo se salta una NAT entre nodos', doc: 'adr/adr-005-salto-de-nat', dato: 'nat', alt: ['adr/adr-006-faro-foro'] },
  { q: 'qué es el faro de la flota', doc: 'adr/adr-006-faro-foro', dato: 'faro' },
  { q: 'qué es un split-brain', doc: 'protocol/ddp-split-brain-diseno', dato: 'split' },
  { q: 'qué es la cota de epoch', doc: 'protocol/cota-de-epoch', dato: 'epoch' },
  { q: 'qué es la PDB', doc: 'architecture/pdb-first-architecture', dato: 'pdb', alt: ['architecture/pdb_primer'] },
  { q: 'qué es el protocolo DDP', doc: 'protocol/ddp-lumen-spec', dato: 'ddp', alt: ['protocol/ddp-indice'] },
  { q: 'qué es M-Light', doc: 'architecture/m-light', dato: 'm-light' },
];
