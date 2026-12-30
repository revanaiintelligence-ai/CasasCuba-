// Chat del cliente: página propia con burbujas (cliente a la derecha, asistente a la izquierda).
// Las respuestas del asistente se muestran como texto seguro: párrafos, listas con puntos y negritas.
(function () {
  var hilo = document.getElementById('chat-hilo');
  var form = document.getElementById('chat-form');
  if (!hilo || !form) return;
  var campo = form.querySelector('textarea');
  // Pregunta llegada desde la portada (?pregunta=...): se deja escrita para que el cliente la envíe.
  var pregunta = new URLSearchParams(location.search).get('pregunta');
  if (pregunta && campo) campo.value = pregunta.slice(0, 500);
  var zona = document.getElementById('chat-zona');
  var login = document.getElementById('chat-login');
  var quien = document.getElementById('chat-quien');
  var error = document.getElementById('chat-error');
  var btnRefrescar = document.getElementById('chat-refrescar');
  var cuota = document.getElementById('chat-cuota');
  var restantes = null;
  // Idioma de respuesta del asistente (lo elige el cliente; se recuerda en este navegador).
  var idioma = 'es';
  try { if (localStorage.getItem('cc-chat-idioma') === 'en') idioma = 'en'; } catch (e) {}
  var botonesIdioma = document.querySelectorAll('.chat-idioma [data-idioma]');
  function pintarIdioma() {
    botonesIdioma.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-idioma') === idioma)); });
    campo.placeholder = idioma === 'en' ? 'Type your question' : 'Escriba su consulta';
  }
  botonesIdioma.forEach(function (b) {
    b.addEventListener('click', function () {
      idioma = b.getAttribute('data-idioma');
      try { localStorage.setItem('cc-chat-idioma', idioma); } catch (e) {}
      pintarIdioma();
    });
  });
  pintarIdioma();
  var MAX_DIA = 5;

  // Muestra cuántas preguntas le quedan hoy al cliente; si no quedan, bloquea el envío.
  function pintarCuota(n) {
    if (!cuota || typeof n !== 'number') return;
    restantes = n;
    var boton = form.querySelector('button[type="submit"]');
    cuota.hidden = false;
    if (n <= 0) {
      cuota.textContent = 'Ya usó sus ' + MAX_DIA + ' preguntas de hoy. Vuelva mañana o deje su solicitud para que CasasCuba le contacte.';
      campo.disabled = true;
      if (boton) boton.disabled = true;
    } else {
      cuota.textContent = 'Le quedan ' + n + ' de ' + MAX_DIA + ' preguntas hoy.';
      campo.disabled = false;
      if (boton) boton.disabled = false;
    }
  }

  function mostrarError(texto) {
    error.textContent = texto;
    error.hidden = false;
  }
  function ocultarError() {
    error.hidden = true;
    error.textContent = '';
  }

  // Texto con **negritas** sin usar innerHTML.
  function enLinea(el, texto) {
    texto = String(texto).replace(/`/g, '');
    var partes = String(texto).split(/\*\*(.+?)\*\*/);
    for (var i = 0; i < partes.length; i++) {
      if (!partes[i]) continue;
      if (i % 2 === 1) {
        var fuerte = document.createElement('strong');
        fuerte.textContent = partes[i];
        el.appendChild(fuerte);
      } else {
        el.appendChild(document.createTextNode(partes[i]));
      }
    }
  }

  // Convierte la respuesta en párrafos y listas (puntos o numeradas).
  function pintarRespuesta(contenedor, texto) {
    var lineas = String(texto || '').replace(/\r/g, '').split('\n');
    var lista = null;
    var tipoLista = null;
    function cerrarLista() { lista = null; tipoLista = null; }
    lineas.forEach(function (linea) {
      var t = linea.trim();
      if (!t) { cerrarLista(); return; }
      var numerada = t.match(/^(\d+)[.)]\s+(.*)$/);
      var punto = t.match(/^[-*•]\s+(.*)$/);
      if (numerada || punto) {
        var tipo = numerada ? 'ol' : 'ul';
        if (tipoLista !== tipo) {
          lista = document.createElement(tipo);
          contenedor.appendChild(lista);
          tipoLista = tipo;
        }
        var li = document.createElement('li');
        enLinea(li, numerada ? numerada[2] : punto[1]);
        lista.appendChild(li);
        return;
      }
      cerrarLista();
      var p = document.createElement('p');
      enLinea(p, t);
      contenedor.appendChild(p);
    });
  }

  // Tarjetas de propiedades con foto principal; cada una abre su ficha.
  function pintarTarjetas(contenedor, propiedades) {
    if (!propiedades || !propiedades.length) return;
    var fila = document.createElement('div');
    fila.className = 'cc-tarjetas';
    propiedades.forEach(function (p) {
      var tarjeta = document.createElement('div');
      tarjeta.className = 'cc-ficha';
      var a = document.createElement('a');
      a.className = 'cc-ficha-enlace';
      a.href = '/p/' + encodeURIComponent(p.referencia);
      if (p.foto) {
        var img = document.createElement('img');
        img.src = p.foto;
        img.alt = p.titulo || '';
        img.loading = 'lazy';
        a.appendChild(img);
      }
      var cuerpo = document.createElement('div');
      cuerpo.className = 'cc-ficha-cuerpo';
      var titulo = document.createElement('strong');
      titulo.textContent = p.titulo || p.referencia;
      cuerpo.appendChild(titulo);
      var precio = document.createElement('span');
      precio.className = 'cc-precio';
      precio.textContent = p.precio != null ? Number(p.precio).toLocaleString('en-US') + ' ' + (p.moneda || '') : 'Precio a consultar';
      cuerpo.appendChild(precio);
      var zona = document.createElement('span');
      zona.className = 'cc-zona';
      zona.textContent = [p.municipio, p.zona].filter(Boolean).join(', ') + (p.habitaciones != null ? ' · ' + p.habitaciones + ' hab.' : '');
      cuerpo.appendChild(zona);
      var ref = document.createElement('span');
      ref.className = 'cc-ref';
      ref.textContent = p.referencia;
      cuerpo.appendChild(ref);
      a.appendChild(cuerpo);
      tarjeta.appendChild(a);
      if (p.video && /^https?:\/\//.test(p.video)) {
        var vid = document.createElement('a');
        vid.className = 'cc-video';
        vid.href = p.video;
        vid.target = '_blank';
        vid.rel = 'noopener nofollow';
        vid.textContent = '▶ Ver video';
        tarjeta.appendChild(vid);
      }
      fila.appendChild(tarjeta);
    });
    contenedor.appendChild(fila);
  }

  function burbuja(rol, texto, propiedades) {
    var d = document.createElement('div');
    d.className = 'cc-burbuja ' + (rol === 'usuario' ? 'cc-tu' : 'cc-ia');
    if (rol === 'usuario') d.textContent = texto;
    else { pintarRespuesta(d, texto); pintarTarjetas(d, propiedades); }
    hilo.appendChild(d);
    hilo.scrollTop = hilo.scrollHeight;
    return d;
  }

  function cargarHistorial() {
    hilo.innerHTML = '';
    fetch('/api/cliente/chat', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : { mensajes: [] }; })
      .then(function (h) {
        var mensajes = h.mensajes || [];
        if (!mensajes.length) {
          var vacio = document.createElement('p');
          vacio.className = 'ayuda';
          vacio.textContent = 'Aún no hay mensajes. Escriba su primera consulta.';
          hilo.appendChild(vacio);
          return;
        }
        mensajes.forEach(function (m) { burbuja(m.rol, m.texto, m.propiedades); });
        pintarCuota(h.restantes);
      })
      .catch(function () { mostrarError('No se pudo cargar la conversación.'); });
  }

  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    var texto = campo.value.trim();
    if (!texto) return;
    ocultarError();
    burbuja('usuario', texto);
    campo.value = '';
    var espera = burbuja('asistente', 'Escribiendo…');
    espera.classList.add('cc-espera');
    fetch('/api/cliente/chat', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mensaje: texto, idioma: idioma })
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (datos) { return { ok: r.ok, status: r.status, datos: datos }; });
    }).then(function (res) {
      espera.remove();
      if (res.ok) {
        burbuja('asistente', res.datos.respuesta, res.datos.propiedades);
        if (restantes !== null) pintarCuota(restantes - 1);
      } else {
        campo.value = texto;
        mostrarError(res.datos.error || 'No se pudo enviar. Inténtelo de nuevo.');
        if (res.status === 429) pintarCuota(0);
      }
    }).catch(function () {
      espera.remove();
      campo.value = texto;
      mostrarError('Sin conexión. Inténtelo de nuevo.');
    });
  });

  campo.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    }
  });

  if (btnRefrescar) btnRefrescar.addEventListener('click', cargarHistorial);

  // Empezar de nuevo: cierra la conversación actual y limpia la pantalla.
  var btnNuevo = document.getElementById('chat-nuevo');
  if (btnNuevo) btnNuevo.addEventListener('click', function () {
    if (!window.confirm('¿Empezar una conversación nueva? Se borrará lo que se ve en pantalla.')) return;
    btnNuevo.disabled = true;
    fetch('/api/cliente/chat/reiniciar', { method: 'POST', credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('reiniciar'); hilo.innerHTML = ''; ocultarError(); cargarHistorial(); })
      .catch(function () { mostrarError('No se pudo empezar una conversación nueva. Inténtelo de nuevo.'); })
      .then(function () { btnNuevo.disabled = false; });
  });

  fetch('/api/cliente/yo', { credentials: 'same-origin' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) {
      if (d && d.codigo) {
        zona.hidden = false;
        quien.textContent = d.codigo;
        cargarHistorial();
      } else {
        login.hidden = false;
      }
    })
    .catch(function () { login.hidden = false; });

  // Icono de WhatsApp flotante: se puede mover por la pantalla y recuerda su posición.
  var wa = document.getElementById('wa-movil');
  if (wa) {
    try {
      var guardada = JSON.parse(localStorage.getItem('cc-wa-pos'));
      if (guardada && typeof guardada.x === 'number') { wa.style.left = guardada.x + 'px'; wa.style.top = guardada.y + 'px'; wa.style.right = 'auto'; wa.style.bottom = 'auto'; }
    } catch (x) { /* sin posición guardada */ }
    var arrastre = null, movido = false;
    wa.addEventListener('pointerdown', function (ev) {
      var r = wa.getBoundingClientRect();
      arrastre = { dx: ev.clientX - r.left, dy: ev.clientY - r.top, x: ev.clientX, y: ev.clientY };
      movido = false;
      wa.setPointerCapture && wa.setPointerCapture(ev.pointerId);
    });
    wa.addEventListener('pointermove', function (ev) {
      if (!arrastre) return;
      if (Math.abs(ev.clientX - arrastre.x) + Math.abs(ev.clientY - arrastre.y) > 6) movido = true;
      if (!movido) return;
      var w = wa.offsetWidth, h = wa.offsetHeight;
      var nx = Math.min(Math.max(0, ev.clientX - arrastre.dx), window.innerWidth - w);
      var ny = Math.min(Math.max(0, ev.clientY - arrastre.dy), window.innerHeight - h);
      wa.style.left = nx + 'px'; wa.style.top = ny + 'px'; wa.style.right = 'auto'; wa.style.bottom = 'auto';
    });
    wa.addEventListener('pointerup', function () {
      if (movido) {
        try { localStorage.setItem('cc-wa-pos', JSON.stringify({ x: parseFloat(wa.style.left), y: parseFloat(wa.style.top) })); } catch (x) {}
      }
      arrastre = null;
    });
    wa.addEventListener('click', function (ev) { if (movido) { ev.preventDefault(); movido = false; } });
  }
})();
