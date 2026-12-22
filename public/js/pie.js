// Pie de página: instalar, compartir y valorar el sitio (las opiniones se revisan antes de publicarse).
(function () {
  var bi = document.getElementById('btn-instalar'), ay = document.getElementById('ayuda-instalar');
  var bc = document.getElementById('btn-compartir');
  var enApp = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
  var esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (bi && !enApp) {
    window.addEventListener('beforeinstallprompt', function (ev) { window.CC_INSTALAR = ev; bi.hidden = false; });
    if (esIOS && ay) ay.hidden = false;
    bi.addEventListener('click', function () {
      if (window.CC_INSTALAR) { window.CC_INSTALAR.prompt(); bi.hidden = true; }
    });
  }
  if (bc) bc.addEventListener('click', function () {
    var datos = { title: 'CasasCuba Real Estate', text: 'Propiedades verificadas. Gestión profesional.', url: location.origin + '/' };
    if (navigator.share) { navigator.share(datos).catch(function () {}); return; }
    if (navigator.clipboard) navigator.clipboard.writeText(datos.url).then(function () {
      bc.textContent = 'Enlace copiado'; setTimeout(function () { bc.textContent = 'Compartir aplicación'; }, 2000);
    });
  });
  // Valoraciones ya aprobadas por el equipo (la vista pública no muestra datos de contacto).
  var lista = document.createElement('div');
  lista.id = 'valoraciones-lista'; lista.className = 'valoraciones';
  var formV = document.getElementById('form-valorar');
  if (formV && window.CC_ENV && CC_ENV.supabaseUrl) {
    formV.parentNode.insertBefore(lista, formV);
    fetch(CC_ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/valoraciones_publicas?select=nombre,estrellas,comentario,created_at&order=created_at.desc&limit=5',
      { headers: { apikey: CC_ENV.anonKey, Authorization: 'Bearer ' + CC_ENV.anonKey } })
      .then(function (r) { return r.json(); })
      .then(function (filas) {
        if (!Array.isArray(filas) || !filas.length) return;
        lista.innerHTML = '<h3>Lo que dicen</h3>' + filas.map(function (f) {
          return '<blockquote class="valoracion"><p class="estrellas-muestra">' + '★'.repeat(f.estrellas || 0) + '☆'.repeat(Math.max(0, 5 - (f.estrellas || 0))) + '</p>' +
            (f.comentario ? '<p>' + CC.escapeHtml(f.comentario) + '</p>' : '') + '<cite>' + CC.escapeHtml(f.nombre || 'Cliente') + '</cite></blockquote>';
        }).join('');
      }).catch(function () {});
  }
  var form = document.getElementById('form-valorar');
  if (form) {
    var oculto = form.querySelector('[data-dato="estrellas"]');
    var estrellas = form.querySelectorAll('.estrella');
    estrellas.forEach(function (b, i) {
      b.addEventListener('click', function () {
        oculto.value = String(i + 1);
        estrellas.forEach(function (x, j) { x.setAttribute('aria-pressed', String(j <= i)); x.textContent = j <= i ? '★' : '☆'; });
      });
    });
  }
})();

// Botón flotante para chatear con el asistente del cliente (no aparece en la propia página de chat).
(function () {
  if (location.pathname.indexOf('/cliente/chat') === 0) return;
  var a = document.createElement('a');
  a.href = '/cliente/chat/';
  a.className = 'chat-flot';
  a.setAttribute('aria-label', 'Chatear con CasasCuba');
  a.textContent = 'Chat';
  document.body.appendChild(a);
})();
