// Formularios de cuenta de cliente. Habla solo con /api/cliente/* (mismo sitio, cookie de sesión).
(function () {
  function mostrar(el, texto, ok) {
    if (!el) return;
    el.hidden = false;
    el.textContent = texto;
    el.className = 'mensaje ' + (ok ? 'ok' : 'error');
  }
  function enviar(url, cuerpo) {
    return fetch(url, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, datos: j }; });
    });
  }
  function leer(form) {
    var o = {};
    new FormData(form).forEach(function (v, k) { o[k] = typeof v === 'string' ? v.trim() : v; });
    var c = form.querySelector('[name=consentimiento]');
    o.consentimiento = c ? c.checked : undefined;
    return o;
  }
  function textoError(datos) {
    if (datos && datos.errores) return Object.keys(datos.errores).map(function (k) { return datos.errores[k]; }).join(' ');
    return (datos && datos.error) || 'No se pudo completar la operación. Inténtalo de nuevo.';
  }

  // Registro
  var reg = document.getElementById('form-registro');
  if (reg) {
    var tipo = reg.querySelector('[name=tipo]');
    var otro = document.getElementById('campo-otro');
    tipo.addEventListener('change', function () { otro.hidden = tipo.value !== 'otro'; });
    reg.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var m = reg.querySelector('.mensaje');
      enviar('/api/cliente/registro', leer(reg)).then(function (r) {
        if (r.ok) { location.href = '/cliente/'; } else { mostrar(m, textoError(r.datos), false); }
      }).catch(function () { mostrar(m, 'Sin conexión. Inténtalo de nuevo.', false); });
    });
    return;
  }

  // Cuenta / entrada
  var estado = document.getElementById('cuenta-estado');
  var form = document.getElementById('form-entrar');
  var enlace = document.getElementById('enlace-registro');
  var salir = document.getElementById('cuenta-salir');
  function pintarSinSesion() {
    form.hidden = false; enlace.hidden = false; salir.hidden = true; estado.hidden = true;
  }
  var chat = document.getElementById('chat');
  var chatMsgs = document.getElementById('chat-mensajes');
  var formChat = document.getElementById('form-chat');
  function burbuja(rol, texto) {
    var b = document.createElement('p');
    b.className = 'burbuja ' + (rol === 'usuario' ? 'tuya' : 'asistente');
    b.textContent = texto;
    chatMsgs.appendChild(b);
    chatMsgs.scrollTop = chatMsgs.scrollHeight;
  }
  function pintarConSesion(d) {
    form.hidden = true; enlace.hidden = true; salir.hidden = false; estado.hidden = false;
    estado.textContent = 'Hola, ' + d.nombre + '. Tu código de cliente es ' + d.codigo + '.';
    chat.hidden = false;
    cargarHistorial();
  }
  function cargarHistorial() {
    chatMsgs.innerHTML = '';
    fetch('/api/cliente/chat', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : { mensajes: [] }; })
      .then(function (h) { (h.mensajes || []).forEach(function (m) { burbuja(m.rol, m.texto); }); });
  }
  var btnRefrescar = document.getElementById('btn-refrescar');
  if (btnRefrescar) btnRefrescar.addEventListener('click', cargarHistorial);
  if (formChat) {
    formChat.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var campo = formChat.querySelector('textarea');
      var m = document.querySelector('#chat .mensaje');
      var texto = campo.value.trim();
      if (!texto) return;
      burbuja('usuario', texto);
      campo.value = '';
      m.hidden = true;
      var pensando = document.createElement('p');
      pensando.className = 'burbuja asistente'; pensando.textContent = 'Escribiendo…';
      chatMsgs.appendChild(pensando);
      enviar('/api/cliente/chat', { mensaje: texto }).then(function (r) {
        pensando.remove();
        if (r.ok) { burbuja('asistente', r.datos.respuesta); } else { campo.value = texto; mostrar(m, textoError(r.datos), false); }
      }).catch(function () { pensando.remove(); campo.value = texto; mostrar(m, 'Sin conexión. Inténtalo de nuevo.', false); });
    });
  }
  fetch('/api/cliente/yo', { credentials: 'same-origin' }).then(function (r) {
    return r.ok ? r.json() : null;
  }).then(function (d) {
    if (d && d.codigo) pintarConSesion(d); else pintarSinSesion();
  }).catch(pintarSinSesion);

  if (form) {
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var m = form.querySelector('.mensaje');
      enviar('/api/cliente/entrada', leer(form)).then(function (r) {
        if (r.ok) { location.reload(); } else { mostrar(m, textoError(r.datos), false); }
      }).catch(function () { mostrar(m, 'Sin conexión. Inténtalo de nuevo.', false); });
    });
  }
  var btn = document.getElementById('btn-salir');
  if (btn) btn.addEventListener('click', function () {
    enviar('/api/cliente/salir', {}).then(function () { location.reload(); });
  });
})();
