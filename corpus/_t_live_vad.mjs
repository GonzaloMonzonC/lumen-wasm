// Banco LOCAL del VAD/barge-in «corte al acabar la palabra» de /demo/voz/live.
// SSE falso + voz falsa CON boundary de palabra → sin modelo, sin cuota, sin micro.
//   (en site/) python3 -m http.server 8148 --bind 127.0.0.1
//   VOZ_URL=http://127.0.0.1:8148 node corpus/_t_live_vad.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'http://127.0.0.1:8148';
let ok = 0, mal = 0;
const prueba = (n, c, extra) => { if (c) { ok++; console.log('  ok   ' + n); } else { mal++; console.log('  MAL  ' + n + (extra ? ' · ' + extra : '')); } };

const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(String(e.message || e).slice(0, 200)));

await page.evaluateOnNewDocument(() => {
  window.__vozLog = []; window.__vozCancel = 0; window.__epoca = 0;
  const fake = {
    paused: false, speaking: false, onvoiceschanged: null, getVoices: () => [],
    speak: (u) => {
      const txt = String(u.text || '');
      const ep = window.__epoca;
      window.__vozLog.push({ t: Math.round(performance.now()), texto: txt });
      setTimeout(() => { if (ep === window.__epoca && u.onstart) { try { u.onstart(); } catch { /* nada */ } } }, 10);
      const id = setInterval(() => {                 // boundary de palabra cada 800 ms
        if (ep !== window.__epoca) { clearInterval(id); return; }
        if (u.onboundary) { try { u.onboundary({ name: 'word', charIndex: 0 }); } catch { /* nada */ } }
      }, 800);
      setTimeout(() => {
        if (ep !== window.__epoca) return;
        clearInterval(id);
        if (u.onend) { try { u.onend(); } catch { /* nada */ } }
      }, 4000 + 40 * txt.length);
    },
    cancel: () => { window.__vozCancel++; window.__epoca++; },
    pause: () => {}, resume: () => {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  // sin micro en headless: getUserMedia rechaza y el VAD no se abre (se prueba su handler)
  if (navigator.mediaDevices) {
    try { navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('sin micro (banco)')); } catch { /* nada */ }
  }
  window.__rec = { inst: null, inicios: 0, paradas: 0 };
  window.webkitSpeechRecognition = class {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; window.__rec.inst = this; }
    start() { window.__rec.inicios++; try { this.onstart && this.onstart(); } catch { /* nada */ } }
    stop() { window.__rec.paradas++; try { this.onend && this.onend(); } catch { /* nada */ } }
    abort() { window.__rec.abortos = (window.__rec.abortos || 0) + 1; try { this.onend && this.onend(); } catch { /* nada */ } }
  };
  window.SpeechRecognition = window.webkitSpeechRecognition;
});

let nStream = 0;
const streamsT = [];
await page.setRequestInterception(true);
page.on('request', (req) => {
  const u = req.url();
  const alWorker = u.includes('/v1/chat/completions') && u.includes('workers.dev');
  if (alWorker && req.method() === 'OPTIONS') {
    return req.respond({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,x-nodo,x-lumen-session', 'Access-Control-Allow-Methods': 'POST' } });
  }
  if (alWorker && req.method() === 'POST') {
    try { if (JSON.parse(req.postData() || '{}').stream === true) { nStream++; streamsT.push(Math.round(performance.now())); } } catch { /* nada */ }
    const cuerpo = 'data: {"choices":[{"delta":{"content":"El precio lo fija la regla, no el modelo."}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":" Eso dice la documentacion de LUMEN."},"finish_reason":"stop"}]}\n\n' +
      'data: [DONE]\n\n';
    return req.respond({ status: 200, headers: { 'Content-Type': 'text/event-stream', 'Access-Control-Allow-Origin': '*' }, body: cuerpo });
  }
  req.continue();
});

const dicta = (texto, esFinal) => page.evaluate((t, fin) => {
  const r = window.__rec && window.__rec.inst;
  if (!r || !r.onresult) return false;
  const res = [{ 0: { transcript: t } }];
  res[0].isFinal = fin;
  r.onresult({ resultIndex: 0, results: res });
  return true;
}, texto, esFinal);

await page.goto(BASE + '/demo/voz/live/?e2e=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => /trozos de \d+ documentos/.test(document.getElementById('meta').textContent), { timeout: 60000 });
prueba('la página /live carga con el corpus (local)', true);

await page.click('#mic');
await page.evaluate(() => { document.getElementById('dicho').value = '¿Qué es el digest recalculable?'; document.getElementById('va').click(); });
await page.waitForFunction(() => (window.__vozLog || []).length >= 1 && document.getElementById('resp').classList.contains('oyendo')
  && ((window.__live.nucleo.voz.estado.lineaDicha) || '').length > 10, { timeout: 60000 });

const antes = await page.evaluate(() => ({ cancel: window.__vozCancel, voces: window.__vozLog.length }));

/* A) VAD oye VOZ HUMANA mientras el asistente habla: NO corta a media palabra */
await page.evaluate(() => window.__live.alOirVozHumana());
await new Promise((r) => setTimeout(r, 200));
const inmediato = await page.evaluate(() => ({ cancel: window.__vozCancel, oyendo: document.getElementById('resp').classList.contains('oyendo') }));
prueba('A1 al oír voz humana NO corta al instante (espera a la palabra)', inmediato.cancel === antes.cancel && inmediato.oyendo, JSON.stringify({ antes, inmediato }));

/* B) …corta en el SIGUIENTE boundary de palabra (la palabra en curso se acaba) */
await page.waitForFunction((c) => window.__vozCancel > c, { timeout: 3000 }, antes.cancel).catch(() => {});
const tras = await page.evaluate(() => ({
  cancel: window.__vozCancel,
  oyendo: document.getElementById('resp').classList.contains('oyendo'),
  pend: ((document.querySelector('#resp .pend') || {}).textContent || '').length,
  voces: window.__vozLog.map((v) => v.texto),
}));
prueba('B1 corta en el siguiente boundary de palabra', tras.cancel > antes.cancel, JSON.stringify({ antes, tras: { cancel: tras.cancel, voces: tras.voces.slice(-2) } }));
prueba('B2 lo no oído queda atenuado (.pend)', tras.pend > 0, 'pend=' + tras.pend);

/* C) después del corte dice un relleno de escucha */
const ultima = (tras.voces[tras.voces.length - 1] || '');
prueba('C1 tras el corte dice un relleno de escucha', /ah|ok|vale/i.test(ultima), JSON.stringify(ultima));

/* C2/C3) EL BUCLE DE «Ah. Ok. Vale.» (visto en Chrome): el relleno es UNA palabra, la regla
 * anti-eco exige 2+ → el STT lo oía y lo tomaba por pregunta → contestaba → se volvía a
 * cortar → otro relleno… Ahora el eco del relleno recién dicho se descarta.            */
const nStreamAntes = nStream;
await dicta(ultima.replace(/[.…]/g, '').trim(), true);   // p.ej. «Ah»: final del eco del relleno
await new Promise((r) => setTimeout(r, 600));
prueba('C2 el eco del relleno (1 palabra) NO lanza otra pregunta', nStream === nStreamAntes, 'streams=' + nStream + ' antes=' + nStreamAntes);

const cancelAntesC3 = await page.evaluate(() => window.__vozCancel);
await dicta(ultima.replace(/[.…]/g, '').trim(), false);   // parcial del eco del relleno
await new Promise((r) => setTimeout(r, 200));
const trasC3 = await page.evaluate(() => ({ cancel: window.__vozCancel }));
prueba('C3 el parcial del relleno NO corta la voz (no hay bucle)', trasC3.cancel === cancelAntesC3, JSON.stringify({ cancelAntesC3, trasC3 }));

/* C2b) VARIANTES del relleno: el STT oye «okay»/«oc» por «ok» y «a»/«eh» por «ah», y varios
 *      rellenos encadenados llegan en un final suelto («okay ah ah okay vale a ok a»,
 *      visto en Chrome 16-dic: se llenó la casilla y lo mandó como pregunta).       */
await page.evaluate(() => { window.__live.decirRellenoEscucha(); window.__live.decirRellenoEscucha(); window.__live.decirRellenoEscucha(); });   // Ok. · Ah, ok. · Vale.
await new Promise((r) => setTimeout(r, 150));
const nAntesC2b = nStream;
await dicta('okay', true);
await new Promise((r) => setTimeout(r, 300));
await dicta('okay ah ah okay vale a ok a', true);
await new Promise((r) => setTimeout(r, 400));
await dicta('oh vale ok ah okay vale a .............................', true);
await new Promise((r) => setTimeout(r, 600));
prueba('C2b variantes del relleno (okay/a/vale/oh + puntos) tampoco lanzan pregunta', nStream === nAntesC2b, 'streams=' + nStream + ' antes=' + nAntesC2b);

/* D) si el reconocedor estaba caído, la voz humana lo reactiva (STT activo) */
await new Promise((r) => setTimeout(r, 1200));   // que expire la guarda del VAD tras el relleno
const d = await page.evaluate(() => {
  const a = window.__rec.inicios;
  window.__rec.inst.onend();            // reconocedor caído: escuchando = false
  window.__live.alOirVozHumana();       // llega voz humana → debe arrancarlo
  return { antes: a, despues: window.__rec.inicios };
});
prueba('D1 si el STT estaba caído, la voz humana lo reactiva', d.despues === d.antes + 1, JSON.stringify(d));

/* E) el dictado sigue funcionando después (pregunta y contesta) */
await dicta('¿Qué dos piezas tiene el diseño de reconvergencia?', true);
await page.waitForFunction(() => document.getElementById('resp').classList.contains('lleno'), { timeout: 60000 });
const e = await page.evaluate(() => ({ via: document.getElementById('via').innerText || '' }));
prueba('E1 el dictado del usuario pregunta y contesta', /llamada/.test(e.via), e.via.slice(0, 80));

/* F) PERRO GUARDIAN: el reconocedor dice «escuchando» pero lleva 12 s sin ningun evento
 *    (Chrome se queda mudo) → watchdog lo aborta/rearma solo, sin pulsar Hablar.     */
const iniciosAntesF = await page.evaluate(() => window.__rec.inicios);
await page.waitForFunction((antes) => (window.__rec.abortos || 0) >= 1 && window.__rec.inicios > antes, { timeout: 25000 }, iniciosAntesF).catch(() => {});
const f = await page.evaluate(() => ({ abortos: window.__rec.abortos || 0, inicios: window.__rec.inicios }));
prueba('F1 watchdog: 12 s sin eventos → abort() y se relanza solo', f.abortos >= 1 && f.inicios > iniciosAntesF, JSON.stringify({ iniciosAntesF, ...f }));

/* G) DICCIONARIO DE DICTADO: «salo» (lo que oye el STT) → «Zalo» (termino del corpus) */
await dicta('que es salo', true);
await page.waitForFunction(() => document.getElementById('dicho').value === 'que es Zalo', { timeout: 3000 }).catch(() => {});
const g = await page.evaluate(() => document.getElementById('dicho').value);
prueba('G1 el dictado se corrige con el vocabulario (salo → Zalo)', g === 'que es Zalo', JSON.stringify(g));

/* H) ENDPOINTING: iOS corta al pausar y da un FINAL; dos finales seguidos dentro de la
 *    gracia de silencio se ACUMULAN en una sola pregunta (no se envia a medias).      */
await dicta('que es el digest', true);
await new Promise((r) => setTimeout(r, 180));            // < gracia (500 ms en escritorio)
await dicta('recalculable', true);
await page.waitForFunction(() => document.getElementById('dicho').value === 'que es el digest recalculable', { timeout: 3000 }).catch(() => {});
const h = await page.evaluate(() => document.getElementById('dicho').value);
prueba('H1 dos finales dentro de la gracia se unen (no se envia a medias)', h === 'que es el digest recalculable', JSON.stringify(h));

/* I) ENDPOINTING SEMÁNTICO (idea de semantic_vad de OpenAI): la gracia depende del texto
 *    — se comprueba el cableado del live (conector → larga, cierre → corta, resto → media) */
const esp = await page.evaluate(() => ({
  conector: window.__live.esperaDictado('me gustaría saber del protocolo y'),
  cierre: window.__live.esperaDictado('¿que es el protocolo?'),
  media: window.__live.esperaDictado('el diseno tiene cinco piezas de reconvergencia'),
  pregunta: window.__live.esperaDictado('que es el protocolo'),
}));
prueba('I1 el live usa la gracia semántica (conector 1000 · cierre 250 · media 500 · pregunta sin ? 250)',
  esp.conector === 1000 && esp.cierre === 250 && esp.media === 500 && esp.pregunta === 250, JSON.stringify(esp));
const esperaMotor = await page.evaluate(() => window.__live.esperaEnMotor());
prueba('I2 la espera la decide el MOTOR (espera.m en la MVM), no el respaldo JS', esperaMotor === true, 'esperaEnMotor=' + esperaMotor);

/* M) ECO con cola basura y con silaba antepuesta - se fija lineaDicha con simularDicho
 *    (sincrono, sin altavoz: el banco no compite con frases en cola de la voz falsa).
 *    M1: "pues yo diria a a" (frase de espera) -> todo eco (antes quedaba "a a" y abria bucle).
 *    M2: "h hola que tal aqui ando listo para lo que necesites si ok a OK vale a OK a OK" ->
 *        todo eco (visto 16-dic en Chrome: la "h" rompia el prefijo y se encolaba como
 *        pregunta; la alineacion contigua lo recorta).                                  */
const m = await page.evaluate(() => {
  window.__live.nucleo.voz.simularDicho('Pues yo diria...');
  const r = window.__live.separarEco('pues yo diria a a', false);
  return { n: r.n, resto: r.resto, eco: r.eco };
});
prueba('M1 eco de frase de espera con cola basura ("a a") se descarta entero', m.n > 0 && m.resto === '', JSON.stringify(m));

const m2 = await page.evaluate(() => {
  window.__live.nucleo.voz.simularDicho('Hola que tal aqui ando listo para lo que necesites. Si quieres te cuento cualquier pieza de Lumen.');
  const r = window.__live.separarEco('h hola que tal aqui ando listo para lo que necesites si ok a OK vale a OK a OK', false);
  return { n: r.n, resto: r.resto };
});
prueba('M2 eco de la respuesta con silaba antepuesta y rellenos -> todo eco', m2.n >= 4 && m2.resto === '', JSON.stringify(m2));

/* M3) final de UNA palabra del eco: con el arranque reforzado («El El documento…») el STT
 *     suelta un final «el» inmediato; con ECO_MIN=2 pasaba como dictado -> pregunta «el» ->
 *     la voz se para (visto 16-dic). Una palabra del usuario que NO esta en lineaDicha pasa. */
const m3 = await page.evaluate(() => {
  window.__live.nucleo.voz.simularDicho('El El documento de entrada es el README, que es la entrada al producto.');
  const r1 = window.__live.separarEco('el', false);
  const r2 = window.__live.separarEco('el el documento de entrada es el readme', false);
  const r3 = window.__live.separarEco('gracias', false);
  return { r1: { n: r1.n, resto: r1.resto }, r2: { n: r2.n, resto: r2.resto }, r3: { n: r3.n, resto: r3.resto } };
});
prueba('M3 final de UNA palabra del eco ("el" del arranque reforzado) -> eco; ajena pasa',
  m3.r1.n === 1 && m3.r1.resto === '' && m3.r2.resto === '' && m3.r3.n === 0 && m3.r3.resto === 'gracias', JSON.stringify(m3));

/* M4) palabra A MEDIAS del eco (visto 16-dic: la voz dice «encontrado, encontrado» y el STT
 *     da «encontra»): prefijo de una palabra de lineaDicha -> eco; y en frase, alineacion. */
const m4 = await page.evaluate(() => {
  window.__live.nucleo.voz.simularDicho('Encontrado, encontrado: el documento de entrada es el README.');
  const r1 = window.__live.separarEco('encontra', false);
  const r2 = window.__live.separarEco('encontra el documento de entrada', false);
  return { r1: { n: r1.n, resto: r1.resto }, r2: { n: r2.n, resto: r2.resto } };
});
prueba('M4 palabra a medias del eco («encontra» de «encontrado») -> eco', m4.r1.n === 1 && m4.r1.resto === '' && m4.r2.resto === '', JSON.stringify(m4));

/* K) TRAS UN CORTE no suenan frases de espera (decirPaso): «Parar voz» calla de verdad */
const antesK = await page.evaluate(() => (window.__vozLog || []).length);
await page.evaluate(() => {
  document.getElementById('parar').click();              // cortarVoz → marcarCorte → callarPasos(true)
  window.__live.nucleo.voz.decirPaso('CHARLA', true);    // el core "sigue trabajando" ([PASO:…])
});
await new Promise((r) => setTimeout(r, 200));
const trasK = await page.evaluate(() => (window.__vozLog || []).length);
prueba('K1 tras cortar, decirPaso NO habla (ni frases de espera)', trasK === antesK, JSON.stringify({ antesK, trasK }));

/* L) TOCAR la respuesta mientras habla la calla (barge-in de dedo; iOS no tiene VAD) */
// si el turno anterior (el dictado de H) sigue en vuelo, el clic de Preguntar se ignora
await page.waitForFunction(() => window.__live.estado().preguntando === false, { timeout: 60000 }).catch(() => {});
await page.evaluate(() => { document.getElementById('dicho').value = 'que es el digest recalculable'; document.getElementById('va').click(); });
await page.waitForFunction(() => document.getElementById('resp').classList.contains('oyendo'), { timeout: 60000 });
const antesL = await page.evaluate(() => window.__vozCancel);
await page.evaluate(() => document.getElementById('resp').click());
await page.waitForFunction((c) => window.__vozCancel > c, { timeout: 5000 }, antesL).catch(() => {});
const trasL = await page.evaluate(() => ({ cancel: window.__vozCancel, oyendo: document.getElementById('resp').classList.contains('oyendo') }));
prueba('L1 tocar la respuesta mientras habla la calla', trasL.cancel > antesL, JSON.stringify({ antesL, trasL }));

prueba('sin pageerrors', errores.length === 0, errores.join('|'));
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
