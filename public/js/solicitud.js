// Formularios públicos → tabla "solicitudes" de Supabase (solo INSERT con la clave anon).
// Las fotos (hasta 4, en formularios con input[data-fotos]) se suben a un bucket PRIVADO.
// La base de datos valida y limita los campos; aquí solo se comprueba lo básico y se evita spam.
(function () {
  var ENV = window.CC_ENV || {};
  var MAX_DATOS = 3900; // la tabla acepta hasta 4000 bytes de JSON
  var MAX_FOTOS = 4, MAX_BYTES = 5 * 1024 * 1024;
  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

  function base() { return (ENV.supabaseUrl || '').replace(/\/+$/, ''); }
  function aviso(form, texto, ok) {
    var el = form.querySelector('.form-aviso');
    el.textContent = texto;
    el.className = 'form-aviso ' + (ok ? 'ok' : 'err');
  }

  function subirFotos(form) {
    var inp = form.querySelector('input[type="file"][data-fotos]');
    if (!inp || !inp.files || !inp.files.length) return Promise.resolve([]);
    var archivos = Array.prototype.slice.call(inp.files, 0, MAX_FOTOS);
    for (var i = 0; i < archivos.length; i++) {
      if (!EXT[archivos[i].type]) return Promise.reject(new Error('tipo'));
      if (archivos[i].size > MAX_BYTES) return Promise.reject(new Error('tamano'));
    }
    var carpeta = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
    return Promise.all(archivos.map(function (f, n) {
      var ruta = carpeta + '/' + n + '-' + Date.now() + '.' + EXT[f.type];
      return fetch(base() + '/storage/v1/object/solicitudes-fotos/' + ruta, {
        method: 'POST',
        headers: { 'apikey': ENV.anonKey, 'Authorization': 'Bearer ' + ENV.anonKey, 'Content-Type': f.type },
        body: f
      }).then(function (r) { if (!r.ok) throw new Error('subida'); return ruta; });
    }));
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

    var boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    aviso(form, 'Enviando…', true);
    subirFotos(form).then(function (rutas) {
      if (rutas.length) datos.fotos = rutas;
      var cuerpo = JSON.stringify({ tipo: tipo, nombre: nombre || null, contacto: contacto, canal: canal, datos: datos });
      if (new Blob([cuerpo]).size > MAX_DATOS + 300) throw new Error('largo');
      return fetch(base() + '/rest/v1/solicitudes', {
        method: 'POST',
        headers: {
          'apikey': ENV.anonKey,
          'Authorization': 'Bearer ' + ENV.anonKey,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: cuerpo
      });
    }).then(function (r) {
      if (!r || !r.ok) throw new Error('HTTP');
      form.reset();
      aviso(form, 'Gracias. Recibimos tu solicitud y te responderemos por el canal que indicaste.', true);
    }).catch(function (err) {
      var msg = 'No pudimos enviar la solicitud. Inténtalo de nuevo o escríbenos por WhatsApp.';
      if (err && err.message === 'tipo') msg = 'Las fotos deben ser JPG, PNG o WebP.';
      if (err && err.message === 'tamano') msg = 'Cada foto debe pesar menos de 5 MB.';
      if (err && err.message === 'largo') msg = 'El mensaje es demasiado largo. Acórtalo un poco.';
      aviso(form, msg, false);
    }).then(function () { boton.disabled = false; });
  }

  document.querySelectorAll('form[data-tipo]').forEach(function (form) {
    form.addEventListener('submit', function (e) { e.preventDefault(); enviar(form); });
  });
})();
