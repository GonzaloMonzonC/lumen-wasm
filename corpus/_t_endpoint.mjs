// Banco del endpointing semántico (demo/voz/endpoint.js) — puro.
//   node corpus/_t_endpoint.mjs
import { esperaSemantica } from '../demo/voz/endpoint.js';

let ok = 0, mal = 0;
const prueba = (n, got, esperado) => {
  const bien = got === esperado;
  if (bien) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + ' · got ' + JSON.stringify(got) + ' esperado ' + JSON.stringify(esperado)); }
};

// base: sin texto → media por plataforma
prueba('sin texto → media escritorio 500', esperaSemantica(''), 500);
prueba('sin texto → media iOS 1100', esperaSemantica('', { esIOS: true }), 1100);

// frase cerrada (?, !, ., …) → espera corta
prueba('«¿qué es el digest?» → corta 250', esperaSemantica('¿qué es el digest recalculable?'), 250);
prueba('«¿qué es el digest?» → corta iOS 400', esperaSemantica('¿qué es el digest recalculable?', { esIOS: true }), 400);
prueba('acaba en punto → corta', esperaSemantica('eso dice la documentacion.'), 250);
prueba('acaba en exclamación → corta', esperaSemantica('muy bien!'), 250);

// acaba en conector/artículo → espera larga (va a seguir hablando)
prueba('«quiero saber del protocolo y» → larga 1000', esperaSemantica('quiero saber del protocolo y'), 1000);
prueba('«… y» → larga iOS 1600', esperaSemantica('quiero saber del protocolo y', { esIOS: true }), 1600);
prueba('«me gustaría saber que» → larga', esperaSemantica('me gustaría saber que'), 1000);
prueba('«la» → larga', esperaSemantica('la'), 1000);
prueba('«de» → larga', esperaSemantica('de'), 1000);

// palabra plena → espera media
prueba('«el diseno tiene cinco piezas de reconvergencia» → media 500', esperaSemantica('el diseno tiene cinco piezas de reconvergencia'), 500);
prueba('«eso es» → media (es no es conector)', esperaSemantica('eso es'), 500);

// interrogativas SIN signo de puntuación (el STT a veces no pone «?») → frase cerrada
prueba('«que es el protocolo» (sin ?) → corta 250', esperaSemantica('que es el protocolo'), 250);
prueba('«¿que es el protocolo» (sin cerrar) → corta', esperaSemantica('¿que es el protocolo'), 250);
prueba('«como funciona la reconvergencia» → corta', esperaSemantica('como funciona la reconvergencia'), 250);
prueba('«por que se usa» → corta', esperaSemantica('por que se usa'), 250);
prueba('«cuanto cuesta el proyecto» → corta', esperaSemantica('cuanto cuesta el proyecto'), 250);
prueba('«cual es el digest» → corta', esperaSemantica('cual es el digest'), 250);
prueba('«que es el protocolo y» → larga (sigue la frase)', esperaSemantica('que es el protocolo y'), 1000);
prueba('«quiero saber del protocolo» → media (no pregunta)', esperaSemantica('quiero saber del protocolo'), 500);

// eagerness: high acorta, low alarga (la espera máxima, como semantic_vad de OpenAI)
prueba('eagerness high ×0.6', esperaSemantica('reconvergencia', { eagerness: 'high' }), 300);
prueba('eagerness low ×1.5', esperaSemantica('reconvergencia', { eagerness: 'low' }), 750);
prueba('eagerness high en frase cerrada', esperaSemantica('¿qué es?', { eagerness: 'high' }), 150);
prueba('eagerness low en frase abierta (iOS)', esperaSemantica('quiero saber y', { esIOS: true, eagerness: 'low' }), 2400);

console.log('\n' + ok + '/' + (ok + mal) + ' correctos');
process.exit(mal ? 1 : 0);
