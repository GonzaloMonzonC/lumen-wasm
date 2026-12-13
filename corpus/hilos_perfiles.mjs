/* 25 hilos de conversación de perfiles REALISTAS que podrían meterle mano a LUMEN.
   Hilos de 2 a 5 preguntas, en el idioma de cada uno (no en el de la documentación),
   porque el fallo típico es que el sistema sabe contestar a "qué es la PDB" pero no
   a "oye, y esto me sirve pa mi tienda?".
   `espera`: qué debería poder contestar (para juzgar), en palabras llanas.        */

export const HILOS = [
  { perfil: 'CTO evaluando', quien: 'Marta, CTO de una fintech de 40 personas',
    hilo: [
      'hola, estamos mirando LUMEN para sustituir un servicio de reglas que tenemos en la nube',
      'qué me cuesta en infraestructura si me lo llevo a mi CPD',
      'y si se me cae un nodo, qué pasa con los datos',
      'esto está listo para producción o es un experimento',
    ] },
  { perfil: 'dev solo', quien: 'Iván, freelance que hace webs para pymes',
    hilo: [
      'quiero montar algo que no dependa de OpenAI, esto me sirve',
      'cuánto tardo en tener algo funcionando',
      'y sin internet funciona',
    ] },
  { perfil: 'estudiante', quien: 'Nuria, 2º de ingeniería, proyecto de fin de grado',
    hilo: [
      'qué es exactamente el motor M-Light',
      'por qué usáis MUMPS y no python',
      'puedo correr esto en el navegador para la demo del tribunal',
    ] },
  { perfil: 'sysadmin', quien: 'Paco, administrador de sistemas de un hospital',
    hilo: [
      'esto puede correr en un servidor windows viejo',
      'qué puertos abre y a dónde llama',
      'los datos salen de mi red en algún momento',
      'cómo lo respaldo',
    ] },
  { perfil: 'periodista tech', quien: 'Laura, escribe en un medio sobre IA',
    hilo: [
      'resúmeme qué es LUMEN en dos frases',
      'quién está detrás y desde cuándo',
      'esto es open source de verdad o open core',
      'tenéis algún paper o benchmark público',
    ] },
  { perfil: 'competidor', quien: 'trabaja en una empresa de orquestación de agentes',
    hilo: [
      'en qué se diferencia de LangChain',
      'por qué decís que un agente es una fila',
      'qué hacéis cuando el modelo alucina',
    ] },
  { perfil: 'socio potencial', quien: 'director de alianzas de una telco',
    hilo: [
      'buscamos algo para clientes con datos sensibles',
      'qué modelo de licencia tiene',
      'podríamos integrarlo en nuestra plataforma',
      'qué soporte ofrecéis',
    ] },
  { perfil: 'ingeniero de datos', quien: 'Sergio, pipelines y almacenamiento',
    hilo: [
      'cómo guarda los datos la PDB',
      'puedo migrar lo que tengo en postgres',
      'qué pasa si dos nodos escriben lo mismo a la vez',
      'cómo sé que las réplicas coinciden',
    ] },
  { perfil: 'hardware', quien: 'Ana, electrónica, quiere correrlo en una placa ARM',
    hilo: [
      'esto corre en armv7',
      'cuánta ram necesita',
      'lo puedo compilar para 32 bits',
    ] },
  { perfil: 'inversor', quien: 'Jorge, business angel',
    hilo: [
      'qué problema resuelve esto que no resuelva ya nadie',
      'cuántos usuarios tenéis',
      'esto lo puede copiar cualquiera',
    ] },
  { perfil: 'profesor FP', quien: 'Mercedes, da clase de sistemas en FP',
    hilo: [
      'esto vale para enseñar bases de datos a chavales',
      'necesito algo que funcione sin internet en el aula',
      'cuánto ocupa la instalación',
    ] },
  { perfil: 'abogado / cumplimiento', quien: 'letrado de protección de datos',
    hilo: [
      'dónde se procesan los datos personales',
      'esto cumple el RGPD',
      'quién es el encargado del tratamiento',
    ] },
  { perfil: 'aficionado', quien: 'Rafa, jubilado que trastea con una raspberry',
    hilo: [
      'quiero probar esto en casa, por dónde empiezo',
      'no sé programar, me va a costar',
    ] },
  { perfil: 'investigador LLM', quien: 'doctorando en modelos de lenguaje',
    hilo: [
      'cómo evitáis que el modelo decida',
      'qué benchmark usáis para medir el RAG',
      'qué es el digest recalculable exactamente',
      'esto mejora la latencia frente a un RAG normal',
    ] },
  { perfil: 'dueño de pyme', quien: 'Carmen, tiene una tienda de materiales',
    hilo: [
      'esto me sirve para llevar los pedidos',
      'entiende el catalogo de mis productos',
      'cuánto me cuesta al mes',
    ] },
  { perfil: 'médico', quien: 'doctor con consulta privada',
    hilo: [
      'puedo tener un asistente que lea mis informes sin que salgan de mi ordenador',
      'esto es seguro para datos de pacientes',
    ] },
  { perfil: 'bibliotecario', quien: 'gestor de fondos documentales',
    hilo: [
      'puedo meter 30.000 documentos y que los busque',
      'cómo de rápido busca',
      'qué formato acepta',
    ] },
  { perfil: 'maintainer OSS', quien: 'mantiene un proyecto open source',
    hilo: [
      'qué licencia tiene y qué obliga',
      'puedo hacer un fork y venderlo',
      'aceptáis contribuciones',
    ] },
  { perfil: 'seguridad', quien: 'analista de seguridad ofensiva',
    hilo: [
      'cómo se autentica un nodo',
      'qué cifrado usáis',
      'esto aguanta un ataque de replay',
      'habéis auditado el código',
    ] },
  { perfil: 'chaval curioso', quien: 'Diego, 15 años, sabe algo de python',
    hilo: [
      'qué es esto de lumen en plan fácil',
      'puedo hacer un juego con esto',
    ] },
  { perfil: 'traductor', quien: 'traductora jurada',
    hilo: [
      'esto traduce documentos',
      'mantiene el formato',
      'funciona con catalán',
    ] },
  { perfil: 'diseñador de producto', quien: 'UX de una app de salud',
    hilo: [
      'puedo meter esto dentro de mi app',
      'cómo sería la experiencia de usuario',
      'cuánto tarda en contestar',
    ] },
  { perfil: 'robotista', quien: 'ingeniero de una empresa de robots',
    hilo: [
      'esto puede correr en el propio robot sin nube',
      'cuánta latencia tiene la decisión',
      'qué pasa si pierde la conexión',
    ] },
  { perfil: 'ingeniero jubilado', quien: 'Antonio, 68 años, viene de MUMPS',
    hilo: [
      'esto es MUMPS de verdad o un invento',
      'mantiene las globals y el $ORDER',
      'qué habéis cambiado del lenguaje',
    ] },
  { perfil: 'consultor', quien: 'asesor que implanta soluciones en clientes',
    hilo: [
      'cuánto se tarda en implantar esto en un cliente',
      'qué necesito saber yo para mantenerlo',
      'tenéis documentación decente',
    ] },
];
