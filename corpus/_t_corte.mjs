// Banco del CORTE de respuesta: ¿se detecta una frase sin terminar y se une la
// continuación sin duplicar palabras? (el caso real: «…y me cae bien el»)
// node _t_corte.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e).slice(0, 180)));
await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });
await new Promise((r) => setTimeout(r, 2500));

let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const r = await page.evaluate(() => {
  const c = window.__voz.corte;
  return {
    cortada: c.terminada('Y me cae bien el'),
    cerrada: c.terminada('Menos épica y más «519/519».'),
    parentesis: c.terminada('(así lo dicen)'),
    dos_puntos: c.terminada('Lo que sigue'),
    union_palabra: c.unir('me cae bien el', 'el pragmatismo de no rizar el rizo.'),
    union_frase: c.unir('Frase completa.', 'Otra frase.'),
    union_trozo: c.unir('El motor dice que la regla sigue funcionando y se dice lo que se ha encontrado', 'la regla sigue funcionando y se dice lo que se ha encontrado, sin inventar.'),
  };
});
console.log('  ' + JSON.stringify(r));

prueba('detecta la frase cortada', r.cortada === false);
prueba('acepta frase cerrada con comillas y punto', r.cerrada === true);
prueba('acepta cierre con paréntesis', r.parentesis === true);
prueba('sin punto final = cortada', r.dos_puntos === false);
prueba('no duplica la palabra del corte', r.union_palabra === 'me cae bien el pragmatismo de no rizar el rizo.', r.union_palabra);
prueba('une frases normales con espacio', r.union_frase === 'Frase completa. Otra frase.', r.union_frase);
prueba('quita el trozo repetido largo', !/encontrado la regla/.test(r.union_trozo) && /sin inventar\.$/.test(r.union_trozo), r.union_trozo);
prueba('sin errores de página', errores.length === 0, errores[0] || '');

console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
