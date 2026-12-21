// Bandeja de solicitudes del panel: publicar comentarios, avisar por WhatsApp o escribir a quien contactó.
// Usa la misma sesión de administrador que /admin/ (mismo sitio). Las políticas de la base de datos
// solo permiten leer y cambiar solicitudes a administradoras (is_admin()).
(function () {
  var ENV = window.CC_ENV || {};
  var app = document.getElementById('app');
  var sb = null;
  var TIPOS = { publicar: 'Quiere vender', comprar: 'Quiere comprar', valoracion: 'Valoración', alerta: 'Alerta de precio', contacto: 'Contacto' };
  var ESTADOS = { nueva: 'Nueva', atendida: 'Atendida', descartada: 'Descartada', publicada: 'Publicada' };
  var filtro = { tipo: new URLSearchParams(location.search).get('tipo') || '', estado: 'nueva' };
  if (!TIPOS[filtro.tipo]) filtro.tipo = '';

  function e(s) { return CC.escapeHtml(s == null ? '' : String(s)); }
  function soloDigitos(s) { return String(s || '').replace(/\D/g, ''); }
  function fecha(s) { try { return new Date(s).toLocaleString('es-CU', { dateStyle: 'short', timeStyle: 'short' }); } catch (x) { return s || ''; } }

  function resumen(s) {
    var d = s.datos || {};
    if (s.tipo === 'publicar') return [d.tipo_propiedad, d.ubicacion].filter(Boolean).join(' · ');
    if (s.tipo === 'comprar') return [d.busco, d.zona, d.presupuesto].filter(Boolean).join(' · ');
    if (s.tipo === 'valoracion') return (d.estrellas ? '★ ' + d.estrellas + '/5 · ' : '') + (d.comentario || '');
    if (s.tipo === 'alerta') return [d.precio_min && ('desde ' + d.precio_min), d.precio_max && ('hasta ' + d.precio_max), d.moneda, d.zona].filter(Boolean).join(' · ');
    return d.mensaje || '';
  }

  function barra() {
    return '<header class="sol-cab"><a href="/admin/">← Panel</a><h1>Solicitudes</h1></header>' +
      '<div class="sol-filtros">' +
      '<label>Tipo <select id="f-tipo"><option value="">Todas</option>' +
      Object.keys(TIPOS).map(function (k) { return '<option value="' + k + '"' + (filtro.tipo === k ? ' selected' : '') + '>' + TIPOS[k] + '</option>'; }).join('') +
      '</select></label>' +
      '<label>Estado <select id="f-estado"><option value="">Todos</option>' +
      Object.keys(ESTADOS).map(function (k) { return '<option value="' + k + '"' + (filtro.estado === k ? ' selected' : '') + '>' + ESTADOS[k] + '</option>'; }).join('') +
      '</select></label></div>';
  }

  function fila(s) {
    return '<li class="sol-item"><button type="button" class="sol-abrir" data-id="' + e(s.id) + '">' +
      '<span class="sol-tipo">' + e(TIPOS[s.tipo] || s.tipo) + ' · <em>' + e(ESTADOS[s.estado] || s.estado) + '</em></span>' +
      '<strong>' + e(s.nombre || 'Sin nombre') + '</strong>' +
      '<span class="sol-res">' + e(resumen(s)) + '</span>' +
      '<span class="sol-fecha">' + e(fecha(s.created_at)) + ' · ' + e(s.canal) + ' · ' + e(s.contacto) + '</span>' +
      '</button></li>';
  }

  async function listar() {
    app.innerHTML = '<p class="cargando">Cargando solicitudes…</p>';
    var q = sb.from('solicitudes').select('*').order('created_at', { ascending: false }).limit(200);
    if (filtro.tipo) q = q.eq('tipo', filtro.tipo);
    if (filtro.estado) q = q.eq('estado', filtro.estado);
    var r = await q;
    if (r.error) { app.innerHTML = barra() + '<p class="sol-error">No se pudieron cargar: ' + e(r.error.message) + '</p>'; return; }
    app.innerHTML = barra() + (r.data.length ? '<ul class="sol-lista">' + r.data.map(fila).join('') + '</ul>' : '<p class="vacio">No hay solicitudes con este filtro.</p>');
    document.getElementById('f-tipo').addEventListener('change', function (ev) { filtro.tipo = ev.target.value; listar(); });
    document.getElementById('f-estado').addEventListener('change', function (ev) { filtro.estado = ev.target.value; listar(); });
    app.querySelectorAll('.sol-abrir').forEach(function (b) { b.addEventListener('click', function () { detalle(b.getAttribute('data-id')); }); });
  }

  function mensajeFor(s) {
    var d = s.datos || {}, n = s.nombre ? ' ' + s.nombre : '';
    if (s.tipo === 'comprar') return 'Hola' + n + ', le escribimos de CasasCuba Real Estate sobre su búsqueda' + (d.busco ? ': ' + d.busco : '') + (d.zona ? ' en ' + d.zona : '') + '. ¿Podemos conversar?';
    if (s.tipo === 'publicar') return 'Hola' + n + ', le escribimos de CasasCuba Real Estate sobre su propiedad' + (d.tipo_propiedad ? ' (' + d.tipo_propiedad + ')' : '') + (d.ubicacion ? ' en ' + d.ubicacion : '') + '. ¿Podemos conversar?';
    return 'Hola' + n + ', le escribimos de CasasCuba Real Estate.';
  }

  async function detalle(id) {
    app.innerHTML = '<p class="cargando">Cargando…</p>';
    var r = await sb.from('solicitudes').select('*').eq('id', id).single();
    if (r.error) { app.innerHTML = '<p class="sol-error">' + e(r.error.message) + '</p>'; return; }
    var s = r.data, d = s.datos || {}, num = soloDigitos(s.contacto), esCorreo = /@/.test(s.contacto || '');
    var fotos = Array.isArray(d.fotos) ? d.fotos : [];
    var fotosHtml = '';
    if (fotos.length) {
      var urls = await Promise.all(fotos.map(function (ruta) {
        return sb.storage.from('solicitudes-fotos').createSignedUrl(ruta, 900).then(function (x) { return x.data ? x.data.signedUrl : ''; });
      }));
      fotosHtml = '<div class="sol-fotos">' + urls.filter(Boolean).map(function (u) { return '<img src="' + e(u) + '" alt="Foto de la propiedad" loading="lazy">'; }).join('') + '</div>';
    }
    var campos = Object.keys(d).filter(function (k) { return k !== 'fotos'; }).map(function (k) {
      return '<tr><th>' + e(k) + '</th><td>' + e(typeof d[k] === 'object' ? JSON.stringify(d[k]) : d[k]) + '</td></tr>';
    }).join('');
    var contacto = '';
    if (!esCorreo && num.length >= 5) contacto += '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/' + num + '?text=' + encodeURIComponent(mensajeFor(s)) + '">Escribir por WhatsApp</a>';
    if (esCorreo) contacto += '<a class="btn" href="mailto:' + e(s.contacto) + '?subject=' + encodeURIComponent('CasasCuba Real Estate') + '&body=' + encodeURIComponent(mensajeFor(s)) + '">Escribir por correo</a>';
    var acciones = '';
    if (s.tipo === 'valoracion') {
      acciones += '<button type="button" class="btn" data-estado="publicada">Publicar comentario</button>' +
                  '<button type="button" class="btn btn-sec" data-estado="descartada">Descartar</button>';
    } else {
      acciones += '<button type="button" class="btn btn-sec" data-estado="atendida">Marcar atendida</button>' +
                  '<button type="button" class="btn btn-sec" data-estado="descartada">Descartar</button>';
    }
    app.innerHTML = '<header class="sol-cab"><a href="#" id="volver">← Solicitudes</a><h1>' + e(TIPOS[s.tipo] || s.tipo) + '</h1></header>' +
      '<section class="sol-det">' +
      '<p><strong>' + e(s.nombre || 'Sin nombre') + '</strong> · ' + e(s.canal) + ' · ' + e(s.contacto) + '</p>' +
      '<p class="sol-fecha">Recibida ' + e(fecha(s.created_at)) + ' · Estado: ' + e(ESTADOS[s.estado] || s.estado) + '</p>' +
      fotosHtml +
      '<table class="sol-tabla"><tbody>' + campos + '</tbody></table>' +
      '<div class="sol-acc">' + contacto + '</div>' +
      '<div class="sol-acc">' + acciones + '</div>' +
      '<label class="sol-notas">Notas internas (solo administración)<textarea id="notas" maxlength="2000" rows="4">' + e(s.notas || '') + '</textarea></label>' +
      '<button type="button" class="btn btn-sec" id="guardar-notas">Guardar notas</button>' +
      '<p><button type="button" class="btn btn-sec sol-peligro" id="eliminar">Eliminar solicitud</button></p>' +
      '<p class="sol-aviso" id="sol-aviso" role="status"></p></section>';
    document.getElementById('volver').addEventListener('click', function (ev) { ev.preventDefault(); listar(); });
    var aviso = document.getElementById('sol-aviso');
    app.querySelectorAll('[data-estado]').forEach(function (b) {
      b.addEventListener('click', async function () {
        var nuevo = b.getAttribute('data-estado');
        var u = await sb.from('solicitudes').update({ estado: nuevo }).eq('id', s.id);
        if (u.error) { aviso.textContent = 'No se pudo cambiar: ' + u.error.message; return; }
        aviso.textContent = 'Estado actualizado: ' + (ESTADOS[nuevo] || nuevo) + '.';
      });
    });
    document.getElementById('eliminar').addEventListener('click', async function () {
      if (!window.confirm('¿Eliminar esta solicitud y sus fotos? No se puede deshacer.')) return;
      aviso.textContent = 'Eliminando…';
      if (fotos.length) {
        var b = await sb.storage.from('solicitudes-fotos').remove(fotos);
        if (b.error) { aviso.textContent = 'No se pudieron borrar las fotos: ' + b.error.message; return; }
      }
      var u = await sb.from('solicitudes').delete().eq('id', s.id);
      if (u.error) { aviso.textContent = 'No se pudo eliminar: ' + u.error.message; return; }
      listar();
    });
    document.getElementById('guardar-notas').addEventListener('click', async function () {
      var u = await sb.from('solicitudes').update({ notas: document.getElementById('notas').value.trim() || null }).eq('id', s.id);
      aviso.textContent = u.error ? 'No se pudieron guardar las notas: ' + u.error.message : 'Notas guardadas.';
    });
  }

  async function arrancar() {
    if (!window.supabase || !ENV.supabaseUrl || !ENV.anonKey) { app.innerHTML = '<div class="login"><h1>Falta configurar la conexión</h1></div>'; return; }
    sb = window.supabase.createClient(ENV.supabaseUrl, ENV.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    var s = await sb.auth.getSession();
    if (!s.data || !s.data.session) {
      app.innerHTML = '<div class="login"><h1>Inicia sesión</h1><p>Entra primero en el <a href="/admin/">panel</a> con tu cuenta de administrador.</p></div>';
      return;
    }
    listar();
  }
  arrancar();
})();
