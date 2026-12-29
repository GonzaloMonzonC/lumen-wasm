// LUMEN WASM · conmutador de idioma (interfaz + portada)
// El esqueleto (cabecera, portada, pie) va en dos idiomas con data-en / data-es.
// El CONTENIDO de los documentos esta en espanol.
(function () {
  var KEY = 'lumen-wasm-lang';
  var DEFAULT = 'es';

  function aplicar(lang) {
    if (lang !== 'en' && lang !== 'es') lang = DEFAULT;
    document.documentElement.dataset.lang = lang;
    document.querySelectorAll('[data-' + lang + ']').forEach(function (el) {
      var v = el.getAttribute('data-' + lang);
      if (v !== null && v !== '') el.textContent = v;
    });
    document.querySelectorAll('[data-' + lang + '-html]').forEach(function (el) {
      var v = el.getAttribute('data-' + lang + '-html');
      if (v !== null && v !== '') el.innerHTML = v;
    });
    var len = document.getElementById('len');
    var les = document.getElementById('les');
    if (len) { len.className = lang === 'en' ? 'on' : ''; len.style.background = lang === 'en' ? 'var(--cyan,#22d3ee)' : 'transparent'; len.style.color = lang === 'en' ? '#06121a' : 'var(--faint,#6b7280)'; }
    if (les) { les.className = lang === 'es' ? 'on' : ''; les.style.background = lang === 'es' ? 'var(--cyan,#22d3ee)' : 'transparent'; les.style.color = lang === 'es' ? '#06121a' : 'var(--faint,#6b7280)'; }
  }

  function guardar(lang) {
    try { localStorage.setItem(KEY, lang); } catch (e) {}
    aplicar(lang);
  }

  function init() {
    var guardado = null;
    try { guardado = localStorage.getItem(KEY); } catch (e) {}
    aplicar(guardado || DEFAULT);
    var len = document.getElementById('len');
    var les = document.getElementById('les');
    if (len) len.addEventListener('click', function () { guardar('en'); });
    if (les) les.addEventListener('click', function () { guardar('es'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
