/* Modal de `user:ask`, con form y widgets.

   CONTRATO (lo de siempre + lo nuevo):
     $DEVICE("user:ask","¿Cómo te llamas?")             -> texto (modal de una pregunta)
     $DEVICE("user:ask","form:{...json...}")           -> JSON  {"campo":"valor", ...}
     $DEVICE("user:ask","form:{...json...}")           -> si cancela, JSON con valores por defecto

   El ESQUEMA es JSON con esta forma (todo menos `fields` es opcional):
     {
       "title":  "antes de responder",
       "sub":    "esto decide lo que te digo",
       "fields": [
         { "id":"tam", "label":"¿Tamaño de tu empresa?", "type":"select",
           "options":["1-10","11-50","51-200","+200"], "default":"11-50" },
         { "id":"donde", "label":"¿Dónde lo pondrías?", "type":"radio",
           "options":[["cpd","en mi CPD"],["nube","en la nube"]] },
         { "id":"presu", "label":"Presupuesto (€/mes)", "type":"range",
           "min":0, "max":5000, "step":100, "default":500 },
         { "id":"check", "label":"¿Tienes datos sensibles?", "type":"checkbox" },
         { "id":"notas", "label":"Algo más que deba saber", "type":"textarea",
           "placeholder":"opcional", "max":200 },
         { "id":"email", "label":"Tu email", "type":"text", "placeholder":"...",
           "pattern":"^[^@ ]+@[^@ ]+\\.[a-z]{2,}$" }
       ]
     }
   Tipos: text (defecto), textarea, select, radio, checkbox, range.

   Se valida en el que devuelve: `required:true` en un campo vacío no deja enviar;
   `pattern` no casa → se marca el campo. El botón se llama `Enviar` y el
   cancelar NO existe como escape: siempre devuelve algo (cerrar = defaults).
*/
export function crearModalForm({ $, escapar }) {
  let resolver = null;

  function htmlCampo(f, i) {
    const id = 'mbf_' + i;
    const lbl = '<label class="mbf-lbl" for="' + id + '">' + escapar(f.label || f.id) +
      (f.required ? ' <b class="mbf-req">*</b>' : '') + '</label>';
    const t = String(f.type || 'text');
    if (t === 'select') {
      const ops = (f.options || []).map((o) => {
        const val = Array.isArray(o) ? o[0] : o;
        const txt = Array.isArray(o) ? o[1] : o;
        return '<option value="' + escapar(val) + '"' + (String(val) === String(f.default) ? ' selected' : '') + '>' + escapar(txt) + '</option>';
      }).join('');
      return '<div class="mbf-campo">' + lbl + '<select class="mbf-in" id="' + id + '" data-mbf="' + escapar(f.id) + '">' + ops + '</select></div>';
    }
    if (t === 'radio') {
      const ops = (f.options || []).map((o, k) => {
        const val = Array.isArray(o) ? o[0] : o;
        const txt = Array.isArray(o) ? o[1] : o;
        return '<label class="mbf-radio"><input type="radio" name="' + id + '" value="' + escapar(val) + '"' +
          (String(val) === String(f.default) || (!f.default && k === 0) ? ' checked' : '') +
          ' data-mbf="' + escapar(f.id) + '"> ' + escapar(txt) + '</label>';
      }).join('');
      return '<div class="mbf-campo">' + lbl + '<div class="mbf-radios">' + ops + '</div></div>';
    }
    if (t === 'checkbox') {
      return '<div class="mbf-campo mbf-check"><label class="mbf-radio"><input type="checkbox" id="' + id + '"' +
        (f.default ? ' checked' : '') + ' data-mbf="' + escapar(f.id) + '"> ' + escapar(f.label || f.id) + '</label></div>';
    }
    if (t === 'range') {
      const min = f.min ?? 0, max = f.max ?? 100, step = f.step ?? 1;
      const val = f.default ?? min;
      return '<div class="mbf-campo">' + lbl +
        '<div class="mbf-range"><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step +
        '" value="' + val + '" data-mbf="' + escapar(f.id) + '" oninput="this.nextElementSibling.textContent=this.value">' +
        '<output>' + val + '</output></div></div>';
    }
    if (t === 'textarea') {
      return '<div class="mbf-campo">' + lbl + '<textarea class="mbf-in" id="' + id + '" rows="2" ' +
        (f.max ? 'maxlength="' + f.max + '" ' : '') +
        'placeholder="' + escapar(f.placeholder || '') + '" data-mbf="' + escapar(f.id) + '">' +
        escapar(f.default || '') + '</textarea></div>';
    }
    return '<div class="mbf-campo">' + lbl + '<input class="mbf-in" id="' + id + '" type="text" ' +
      'placeholder="' + escapar(f.placeholder || '') + '" value="' + escapar(f.default || '') + '" ' +
      'data-mbf="' + escapar(f.id) + '"></div>';
  }

  function leer() {
    const out = {};
    for (const el of document.querySelectorAll('#mbf-form [data-mbf]')) {
      const k = el.getAttribute('data-mbf');
      if (el.type === 'checkbox') out[k] = el.checked;
      else if (el.type === 'radio') { if (el.checked) out[k] = el.value; }
      else if (el.type === 'range') out[k] = Number(el.value);
      else out[k] = el.value;
    }
    return out;
  }

  function validar(esquema, vals) {
    const malos = [];
    for (const f of (esquema.fields || [])) {
      const v = vals[f.id];
      const vacio = v === undefined || v === null || String(v).trim() === '' || v === false;
      if (f.required && vacio && f.type !== 'checkbox') { malos.push(f.id); continue; }
      if (f.pattern && String(v || '').trim() !== '' && !new RegExp(f.pattern).test(String(v))) malos.push(f.id);
    }
    return malos;
  }

  function abrir(esquema, opciones = {}) {
    return new Promise((resolve) => {
      resolver = resolve;
      const caja = document.getElementById('mbf');
      document.getElementById('mbf-titulo').textContent = esquema.title || opciones.titulo || 'La rutina te pregunta';
      document.getElementById('mbf-sub').textContent = esquema.sub || opciones.sub || '';
      document.getElementById('mbf-form').innerHTML = (esquema.fields || []).map(htmlCampo).join('');
      document.getElementById('mbf-error').textContent = '';
      caja.hidden = false;
      setTimeout(() => { const p = caja.querySelector('input,select,textarea'); if (p) p.focus(); }, 30);
    });
  }

  function cerrar(valor) {
    document.getElementById('mbf').hidden = true;
    const r = resolver; resolver = null;
    if (r) r(valor);
  }

  // listeners (se enganchan una vez, al crear)
  document.getElementById('mbf-ok').onclick = () => {
    const esquema = window.__mbfEsquema || { fields: [] };
    const vals = leer();
    const malos = validar(esquema, vals);
    if (malos.length) {
      document.getElementById('mbf-error').textContent = 'Falta: ' + malos.join(', ');
      const el = document.querySelector('#mbf-form [data-mbf="' + malos[0] + '"]');
      if (el) el.focus();
      return;
    }
    cerrar(JSON.stringify(vals));
  };
  document.getElementById('mbf-cancel').onclick = () => {
    const esquema = window.__mbfEsquema || { fields: [] };
    const def = {};
    for (const f of (esquema.fields || [])) {
      if (f.default !== undefined) def[f.id] = f.default;
      else if (f.type === 'checkbox') def[f.id] = false;
      else if (f.type === 'range') def[f.id] = f.min ?? 0;
      else def[f.id] = '';
    }
    cerrar(JSON.stringify(def));
  };
  const caja = document.getElementById('mbf');
  caja.addEventListener('click', (e) => {
    if (e.target === caja) document.getElementById('mbf-cancel').click();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !caja.hidden) document.getElementById('mbf-cancel').click();
  });

  return { abrir };
}

/* Decide si un user:ask es texto libre o formulario. Devuelve {form, esquema}|null. */
export function leerEsquema(pregunta) {
  const s = String(pregunta || '');
  if (!s.startsWith('form:')) return null;
  try {
    const esquema = JSON.parse(s.slice(5));
    if (!esquema || !Array.isArray(esquema.fields)) return null;
    return { form: true, esquema };
  } catch { return null; }
}
