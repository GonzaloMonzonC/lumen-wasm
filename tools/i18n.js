// LUMEN WASM · conmutador de idioma (interfaz + documentos)
// 30-dic-2026: los documentos existen en los dos idiomas (X.md = EN, X_ES.md = ES)
// y cada pagina dice cual es su pareja en <html data-par>. El boton EN/ES cambia
// la interfaz Y salta a la pareja si existe; si no existe, queda en la interfaz.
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
    // si esta pagina tiene pareja en el otro idioma, ir a ella
    var otra = document.documentElement.dataset.par;
    var actual = (document.documentElement.lang || '').slice(0, 2);
    if (otra && lang !== actual) location.href = otra;
  }

  function init() {
    var guardado = null;
    try { guardado = localStorage.getItem(KEY); } catch (e) {}
    // sin preferencia guardada manda el idioma de LA PAGINA
    var delDoc = (document.documentElement.lang || '').slice(0, 2);
    aplicar(guardado || (delDoc === 'en' ? 'en' : DEFAULT));
    var len = document.getElementById('len');
    var les = document.getElementById('les');
    if (len) len.addEventListener('click', function () { guardar('en'); });
    if (les) les.addEventListener('click', function () { guardar('es'); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
