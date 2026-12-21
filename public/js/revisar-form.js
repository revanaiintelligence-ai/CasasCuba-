// Muestra sugerencias de redacción en los formularios de publicación. Nunca cambia el texto sin pulsar "Aplicar".
(function () {
  if (!window.CC_REVISAR) return;
  var R = window.CC_REVISAR;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  document.querySelectorAll('form.formulario').forEach(function (form) {
    var caja = document.createElement('div');
    caja.className = 'revisar-box'; caja.setAttribute('aria-live', 'polite'); caja.hidden = true;
    var boton = form.querySelector('button[type="submit"]');
    if (boton) form.insertBefore(caja, boton); else form.appendChild(caja);
    function campos() { return Array.prototype.slice.call(form.querySelectorAll('input[type="text"], input:not([type]), textarea')).filter(function (el) { return el.name !== 'web'; }); }
    function revisarTodo() {
      var todas = [];
      campos().forEach(function (el) {
        if (!el.value.trim()) return;
        R.revisar(el.value).forEach(function (s) { todas.push({ campo: el, s: s }); });
      });
      pintar(todas);
      return todas;
    }
    function pintar(todas) {
      if (!todas.length) { caja.hidden = true; caja.innerHTML = ''; return; }
      caja.hidden = false;
      caja.innerHTML = '<p><strong>Revisa la redacción antes de publicar:</strong></p><ul>' + todas.map(function (x) {
        return '<li>“' + esc(x.s.original) + '” → <strong>' + esc(x.s.sugerido) + '</strong> <span class="mini">(' + esc(x.s.motivo) + ')</span></li>';
      }).join('') + '</ul><button type="button" class="btn btn-sec" data-aplicar>Aplicar sugerencias</button>';
      caja.querySelector('[data-aplicar]').addEventListener('click', function () {
        var porCampo = new Map();
        todas.forEach(function (x) { if (!porCampo.has(x.campo)) porCampo.set(x.campo, []); porCampo.get(x.campo).push(x.s); });
        porCampo.forEach(function (lista, el) { el.value = R.aplicar(el.value, lista); });
        revisarTodo();
      });
    }
    campos().forEach(function (el) { el.addEventListener('blur', revisarTodo); });
    // Puerta suave: antes de enviar, pedir confirmación si todavía hay sugerencias.
    document.addEventListener('submit', function (ev) {
      if (ev.target !== form) return;
      var pendientes = revisarTodo();
      if (pendientes.length && !window.confirm('Hay ' + pendientes.length + ' sugerencia(s) de redacción. ¿Enviar igual?')) {
        ev.preventDefault(); ev.stopImmediatePropagation();
      }
    }, true);
  });
})();
