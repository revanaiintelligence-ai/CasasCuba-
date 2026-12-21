// Formularios públicos → tabla "solicitudes" de Supabase (solo INSERT con la clave anon).
// La base de datos valida y limita los campos; aquí solo se comprueba lo básico y se evita spam.
(function () {
  var ENV = window.CC_ENV || {};
  var MAX_DATOS = 3900; // la tabla acepta hasta 4000 bytes de JSON

  function aviso(form, texto, ok) {
    var el = form.querySelector('.form-aviso');
    el.textContent = texto;
    el.className = 'form-aviso ' + (ok ? 'ok' : 'err');
  }

  function enviar(form) {
    var fd = new FormData(form);
    if (fd.get('web')) return; // campo trampa para robots
    var tipo = form.getAttribute('data-tipo');
    var contacto = String(fd.get('contacto') || '').trim();
    var nombre = String(fd.get('nombre') || '').trim().slice(0, 120);
    var canal = String(fd.get('canal') || 'whatsapp');
    var datos = {};
    form.querySelectorAll('[data-dato]').forEach(function (campo) {
      var v = String(campo.value || '').trim();
      if (v) datos[campo.getAttribute('data-dato')] = v.slice(0, 1000);
    });
    if (contacto.length < 5 || contacto.length > 160) return aviso(form, 'Escribe un número o un contacto válido (entre 5 y 160 caracteres).', false);
    if (!ENV.supabaseUrl || !ENV.anonKey) return aviso(form, 'El envío no está disponible ahora mismo. Escríbenos por WhatsApp.', false);
    var cuerpo = JSON.stringify({ tipo: tipo, nombre: nombre || null, contacto: contacto, canal: canal, datos: datos });
    if (new Blob([cuerpo]).size > MAX_DATOS + 300) return aviso(form, 'El mensaje es demasiado largo. Acórtalo un poco.', false);

    var boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    aviso(form, 'Enviando…', true);
    fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/solicitudes', {
      method: 'POST',
      headers: {
        'apikey': ENV.anonKey,
        'Authorization': 'Bearer ' + ENV.anonKey,
        'Content-Type': 'application/json',
        'Prefer': 'return=minimal'
      },
      body: cuerpo
    }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      form.reset();
      aviso(form, 'Gracias. Recibimos tu solicitud y te responderemos por el canal que indicaste.', true);
    }).catch(function () {
      aviso(form, 'No pudimos enviar la solicitud. Inténtalo de nuevo o escríbenos por WhatsApp.', false);
    }).then(function () { boton.disabled = false; });
  }

  document.querySelectorAll('form[data-tipo]').forEach(function (form) {
    form.addEventListener('submit', function (e) { e.preventDefault(); enviar(form); });
  });
})();
