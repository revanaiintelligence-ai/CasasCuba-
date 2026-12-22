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
// Se puede arrastrar por la pantalla; si solo se toca, abre el chat. La posición se recuerda en este navegador.
(function () {
  if (location.pathname.indexOf('/cliente/chat') === 0) return;
  var a = document.createElement('a');
  a.href = '/cliente/chat/';
  a.className = 'chat-flot';
  a.setAttribute('aria-label', 'Chatear con CasasCuba. Puedes arrastrar este botón.');
  a.textContent = 'Chat';
  document.body.appendChild(a);

  var CLAVE = 'cc-chat-pos';
  var margen = 8;
  function guardar(x, y) {
    try { localStorage.setItem(CLAVE, JSON.stringify({ x: x, y: y })); } catch (e) {}
  }
  function leer() {
    try { return JSON.parse(localStorage.getItem(CLAVE)); } catch (e) { return null; }
  }
  function ajustar(x, y) {
    var w = a.offsetWidth, h = a.offsetHeight;
    var maxX = window.innerWidth - w - margen, maxY = window.innerHeight - h - margen;
    return { x: Math.min(Math.max(x, margen), Math.max(margen, maxX)), y: Math.min(Math.max(y, margen), Math.max(margen, maxY)) };
  }
  function colocar(x, y) {
    var p = ajustar(x, y);
    a.style.left = p.x + 'px';
    a.style.top = p.y + 'px';
    a.style.right = 'auto';
    a.style.bottom = 'auto';
    return p;
  }
  var guardado = leer();
  if (guardado && typeof guardado.x === 'number' && typeof guardado.y === 'number') colocar(guardado.x, guardado.y);

  var inicio = null, arrastrando = false;
  a.addEventListener('pointerdown', function (ev) {
    var r = a.getBoundingClientRect();
    inicio = { px: ev.clientX, py: ev.clientY, x: r.left, y: r.top };
    arrastrando = false;
    a.setPointerCapture && a.setPointerCapture(ev.pointerId);
  });
  a.addEventListener('pointermove', function (ev) {
    if (!inicio) return;
    var dx = ev.clientX - inicio.px, dy = ev.clientY - inicio.py;
    if (!arrastrando && Math.abs(dx) + Math.abs(dy) < 6) return;
    arrastrando = true;
    ev.preventDefault();
    colocar(inicio.x + dx, inicio.y + dy);
  });
  function terminar() {
    if (!inicio) return;
    var fue = arrastrando;
    inicio = null;
    if (fue) {
      var r = a.getBoundingClientRect();
      guardar(r.left, r.top);
      a.dataset.arrastrado = '1';
      setTimeout(function () { delete a.dataset.arrastrado; }, 0);
    }
  }
  a.addEventListener('pointerup', terminar);
  a.addEventListener('pointercancel', function () { inicio = null; });
  a.addEventListener('click', function (ev) {
    if (a.dataset.arrastrado) ev.preventDefault();
  });
  window.addEventListener('resize', function () {
    if (a.style.left) { var r = a.getBoundingClientRect(); colocar(r.left, r.top); }
  });
})();
