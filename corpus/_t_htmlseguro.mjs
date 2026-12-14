// Banco del saneador de HTML (necesita un navegador: usa DOMParser/template de verdad).
// node _t_htmlseguro.mjs          (usa producción)
// VOZ_URL=http://127.0.0.1:8899  node _t_htmlseguro.mjs
import puppeteer from 'puppeteer-core';

const BASE = process.env.VOZ_URL || 'https://lumen-wasm.cadences.app';
const nav = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await nav.newPage();
await page.goto(BASE + '/demo/voz/?e2e=1', { waitUntil: 'domcontentloaded' });

const r = await page.evaluate(async () => {
  const m = await import('/demo/voz/html-seguro.js');
  const S = (h) => m.sanearHtml(h, document);
  const casos = [];
  const prueba = (n, cond, extra) => casos.push({ n, ok: !!cond, extra: extra === undefined ? '' : String(extra) });

  prueba('<script> fuera', S('<p>hola</p><script>alert(1)</script>') === '<p>hola</p>', S('<p>hola</p><script>alert(1)</script>'));
  prueba('<style> fuera CON su contenido', !S('<style>body{display:none}</style><p>ok</p>').includes('display'), S('<style>body{display:none}</style><p>ok</p>'));
  prueba('img con onerror fuera', !/img|onerror/i.test(S('<img src=x onerror=alert(1)>texto')), S('<img src=x onerror=alert(1)>texto'));
  prueba('form e inputs fuera', !/form|input|button/i.test(S('<form><input name=a><button>x</button></form>texto')), S('<form><input name=a><button>x</button></form>texto'));
  prueba('svg fuera', !/svg/i.test(S('<svg><script>alert(1)</script><circle r=3></svg>hola')), S('<svg><script>alert(1)</script><circle r=3></svg>hola'));
  prueba('tabla se queda', S('<table><tr><td>a</td><td>b</td></tr></table>').includes('<table>'), S('<table><tr><td>a</td><td>b</td></tr></table>'));
  prueba('onclick del table fuera', !/onclick/i.test(S('<table onclick="alert(1)"><tr><td>a</td></tr></table>')), S('<table onclick="alert(1)"><tr><td>a</td></tr></table>'));
  prueba('style inline fuera', !/style=/i.test(S('<div style="position:fixed;top:0">x</div>')), S('<div style="position:fixed;top:0">x</div>'));
  prueba('div se desenvuelve (texto queda)', S('<div onclick="x">hola</div>') === 'hola', S('<div onclick="x">hola</div>'));
  prueba('colspan se queda como numero', /colspan="3"/.test(S('<table><tr><td colspan="3">a</td></tr></table>')), S('<table><tr><td colspan="3">a</td></tr></table>'));
  prueba('colspan bestia se recorta a 20', /colspan="20"/.test(S('<table><tr><td colspan="999">a</td></tr></table>')), S('<table><tr><td colspan="999">a</td></tr></table>'));
  prueba('javascript: en href fuera', !/javascript:/i.test(S('<a href="javascript:alert(1)">malo</a>')), S('<a href="javascript:alert(1)">malo</a>'));
  prueba('https se queda con rel=noopener', /rel="noopener noreferrer"/.test(S('<a href="https://x.y/z">bien</a>')), S('<a href="https://x.y/z">bien</a>'));
  prueba('data: en href fuera', !/data:/i.test(S('<a href="data:text/html,<script>x</script>">x</a>')), S('<a href="data:text/html,<script>x</script>">x</a>'));
  prueba('anidado raro no rompe', S('<table><tr><td><ul><li><strong>a</strong></li></ul></td></tr></table>').includes('<strong>a</strong>'), S('<table><tr><td><ul><li><strong>a</strong></li></ul></td></tr></table>'));
  prueba('tieneContenido: tabla vacia no', !m.tieneContenido('\n  <table>\n  </table>\n'), JSON.stringify(S('<table></table>')));
  prueba('tieneContenido: tabla con texto si', m.tieneContenido('<table><tr><td>hola que tal</td></tr></table>'));
  prueba('texto pelado se respeta', S('solo texto') === 'solo texto', S('solo texto'));
  prueba('null no rompe', S(null) === '', JSON.stringify(S(null)));
  return casos;
});

let ok = 0, mal = 0;
for (const c of r) { if (c.ok) { ok++; console.log('  ok   ' + c.n); } else { mal++; console.log('  MAL  ' + c.n + (c.extra ? ' · ' + c.extra : '')); } }
console.log('\nRESUMEN: ' + ok + ' ok · ' + mal + ' mal');
await nav.close();
process.exit(mal ? 1 : 0);
