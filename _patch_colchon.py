import pathlib

p = pathlib.Path('C:/Users/gonzalo/Documents/GitHub/lumen-wasm/demo/voz/index.html')
s = p.read_text(encoding='utf-8')

viejo = """let reproductor = null;
function pararAudio() { if (reproductor) { try { reproductor.pause(); } catch {} reproductor = null; } }

async function hablarReal(texto, tono) {
  const t = TONOS[String(tono || '').trim()] || TONOS.neutral;
  const { url } = await audioDe(texto);
  return new Promise((resolve) => {
    const a = new Audio(url);
    reproductor = a;
    a.playbackRate = Math.max(0.9, Math.min(1.1, t.rate));   // el mp3 ya trae su ritmo
    a.onended = () => { hablando = false; tFinVoz = performance.now(); resolve(true); };
    a.onerror = () => { hablando = false; resolve(false); };
    hablando = true;
    a.play().catch(() => resolve(false));
  }).then((ok) => { if (!ok) throw new Error('no se pudo reproducir'); });
}"""

nuevo = """let reproductor = null;
function pararAudio() { if (reproductor) { try { reproductor.pause(); } catch {} reproductor = null; } }

/* El arranque que se oye como "fade in" no es del sintetizador: es la RAMPA DEL
   DISPOSITIVO de audio (Windows, altavoz, Bluetooth). Afecta igual al mp3 y a la
   voz del navegador, y por eso las dos suenan con el mismo corte.
   Aquí se decodifica el mp3 y se le mete DELANTE un colchón de silencio: la rampa
   se come el silencio y la primera palabra entra entera.                        */
const COLCHON_MS = 400;
let ctxAudio = null;

async function reproducirConColchon(url, rate) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) throw new Error('sin Web Audio');
  ctxAudio = ctxAudio || new Ctx();
  if (ctxAudio.state === 'suspended') await ctxAudio.resume();
  const crudo = await (await fetch(url)).arrayBuffer();
  const audio = await ctxAudio.decodeAudioData(crudo);
  const silencio = ctxAudio.createBuffer(1, Math.ceil(ctxAudio.sampleRate * COLCHON_MS / 1000), ctxAudio.sampleRate);

  const arranca = ctxAudio.currentTime + 0.05;          // margen de reloj
  const colchon = ctxAudio.createBufferSource();
  colchon.buffer = silencio;
  colchon.connect(ctxAudio.destination);
  colchon.start(arranca);

  const fuente = ctxAudio.createBufferSource();
  fuente.buffer = audio;
  fuente.playbackRate.value = rate;
  fuente.connect(ctxAudio.destination);
  fuente.start(arranca + silencio.duration);

  return new Promise((resolve) => {
    fuente.onended = () => { hablando = false; tFinVoz = performance.now(); resolve(true); };
    hablando = true;
    reproductor = { pause: () => { try { fuente.stop(); colchon.stop(); } catch {} } };
  });
}

async function hablarReal(texto, tono) {
  const t = TONOS[String(tono || '').trim()] || TONOS.neutral;
  const rate = Math.max(0.9, Math.min(1.1, t.rate));
  const { url } = await audioDe(texto);
  try {
    return await reproducirConColchon(url, rate);
  } catch (e) {
    // sin Web Audio (o decode falló): reproductor normal, con su rampa
    return new Promise((resolve, reject) => {
      const a = new Audio(url);
      reproductor = a;
      a.playbackRate = rate;
      a.onended = () => { hablando = false; tFinVoz = performance.now(); resolve(true); };
      a.onerror = () => { hablando = false; reject(new Error('no se pudo reproducir')); };
      hablando = true;
      a.play().catch(() => reject(new Error('el navegador bloqueó el audio')));
    });
  }
}"""

assert viejo in s, 'no encuentro hablarReal'
s = s.replace(viejo, nuevo)
p.write_text(s, encoding='utf-8')
print('audio: colchón de 400 ms delante del mp3 (Web Audio)')
