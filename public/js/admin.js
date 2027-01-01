/* CasasCuba – panel de administración privado (todo en español).
   Autenticación y permisos: Supabase Auth + políticas RLS. Aquí no hay secretos. */
(function () {
  'use strict';
  var CC = window.CC, ENV = window.CC_ENV || {};
  var e = CC.escapeHtml;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var app = $('#app');
  var sb, G = { reps: [], cfg: {}, ubic: [] };
  var FORM = null; // estado del formulario de propiedad
  var PAG = 20;

  // ---------------------------------------------------------------- utilidades
  function toast(msg, error) {
    var host = $('#toast'), d = document.createElement('div');
    if (error) d.className = 'err';
    d.textContent = msg; host.appendChild(d);
    setTimeout(function () { d.remove(); }, error ? 7000 : 3500);
  }
  function traducir(m) {
    m = String(m || '');
    if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/row-level security|permission denied/i.test(m)) return 'No tienes permiso para hacer esto. Comprueba que tu usuario es administrador.';
    if (/duplicate key/i.test(m)) return 'Ya existe un registro igual.';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Sin conexión con el servidor. Revisa tu Internet e inténtalo otra vez.';
    if (/JWT expired/i.test(m)) return 'Tu sesión caducó. Vuelve a entrar.';
    return m;
  }
  function chk(res) { if (res && res.error) throw new Error(traducir(res.error.message)); return res; }
  function fallo(err) { console.error(err); toast(err && err.message ? traducir(err.message) : 'Ocurrió un error.', true); }
  function origen() { return (ENV.siteUrl || location.origin).replace(/\/+$/, ''); }
  function enlaceDe(ref) { return CC.enlacePropiedad(origen(), ref); }
  function copiar(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto);
    return new Promise(function (ok, no) {
      var t = document.createElement('textarea'); t.value = texto; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? ok() : no(); } catch (x) { no(x); } t.remove();
    });
  }
  function copiarConAviso(texto, aviso) { copiar(texto).then(function () { toast(aviso || 'Copiado.'); }, function () { toast('No se pudo copiar. Selecciona el texto y cópialo a mano.', true); }); }
  function numOrNull(v) { v = String(v == null ? '' : v).trim().replace(',', '.'); if (v === '') return null; var n = Number(v); return isFinite(n) ? n : NaN; }
  function strOrNull(v) { v = String(v == null ? '' : v).trim(); return v === '' ? null : v; }
  function fechaHora(s) { try { return new Date(s).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' }); } catch (x) { return ''; } }
  function fechaCorta(s) { try { return new Date(s).toLocaleDateString('es', { day: '2-digit', month: 'short', year: 'numeric' }); } catch (x) { return ''; } }
  function opts(mapa, sel, vacio) {
    return (vacio != null ? '<option value="">' + e(vacio) + '</option>' : '') +
      Object.keys(mapa).map(function (k) { return '<option value="' + e(k) + '"' + (String(sel) === String(k) ? ' selected' : '') + '>' + e(mapa[k]) + '</option>'; }).join('');
  }
  function repsOpts(sel) {
    return '<option value="">Sin representante</option>' + G.reps.map(function (r) {
      return '<option value="' + e(r.id) + '"' + (sel === r.id ? ' selected' : '') + '>' + e(r.nombre) + ' (' + e(r.whatsapp) + ')' + (r.activo ? '' : ' – inactivo') + '</option>';
    }).join('');
  }
  async function fetchAll(construir) {
    var out = [], paso = 1000;
    for (var i = 0; i < 200; i++) {
      var r = chk(await construir().range(i * paso, i * paso + paso - 1));
      out = out.concat(r.data || []);
      if (!r.data || r.data.length < paso) break;
    }
    return out;
  }
  function fotoPrincipalUrl(p) {
    var fs = (p.fotos || []).slice().sort(function (a, b) { return (b.principal ? 1 : 0) - (a.principal ? 1 : 0) || (a.orden || 0) - (b.orden || 0); });
    return fs[0] ? CC.fotoUrl(ENV.supabaseUrl, fs[0].thumb_path || fs[0].path) : '';
  }
  function esPublica(p) { return CC.ESTADOS_PUBLICOS.indexOf(p.estado) > -1; }

  // ---------------------------------------------------------------- arranque / sesión
  async function boot() {
    if (!ENV.supabaseUrl || !ENV.anonKey) {
      app.innerHTML = '<div class="login"><h1>Falta configurar la conexión</h1><p>Define <code>SUPABASE_URL</code> y <code>SUPABASE_ANON_KEY</code> en Netlify y vuelve a desplegar (README, paso 4).</p></div>';
      return;
    }
    if (!window.supabase) {
      app.innerHTML = '<div class="login"><h1>No se pudo cargar el panel</h1><p>No se descargó la librería de Supabase. Comprueba tu conexión a Internet y recarga la página.</p></div>';
      return;
    }
    sb = window.supabase.createClient(ENV.supabaseUrl, ENV.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    var s = await sb.auth.getSession();
    if (s.data && s.data.session) await entrar(); else mostrarLogin();
  }

  function mostrarLogin(msg) {
    app.innerHTML = '<form class="login" id="f-login" autocomplete="on">' +
      '<p style="text-align:center;margin:0 0 10px"><img src="/img/logo.png" alt="CasasCuba Real Estate" width="212" height="105" style="display:inline-block;height:auto;max-width:70%;mix-blend-mode:lighten" data-quitar-si-error></p>' +
      '<h1>Panel de administración</h1>' +
      '<div class="campo"><label for="l-email">Correo electrónico</label><input id="l-email" type="email" autocomplete="username" required></div>' +
      '<div class="campo"><label for="l-pass">Contraseña</label><input id="l-pass" type="password" autocomplete="current-password" required></div>' +
      '<p class="error-txt" id="l-err" role="alert">' + e(msg || '') + '</p>' +
      '<button class="btn" type="submit" style="width:100%">Entrar</button></form>';
    $$('img[data-quitar-si-error]').forEach(function (img) { img.addEventListener('error', function () { img.remove(); }); });
    $('#f-login').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var b = $('button', ev.target); b.disabled = true; $('#l-err').textContent = '';
      var r = await sb.auth.signInWithPassword({ email: $('#l-email').value.trim(), password: $('#l-pass').value });
      b.disabled = false;
      if (r.error) { $('#l-err').textContent = traducir(r.error.message); return; }
      await entrar();
    });
  }

  async function salir() { await sb.auth.signOut(); location.hash = ''; mostrarLogin(); }

  async function entrar() {
    var r = await sb.rpc('is_admin');
    if (r.error || r.data !== true) {
      app.innerHTML = '<div class="login"><h1>Sin permisos</h1><p>Tu usuario ha entrado correctamente, pero todavía no es administrador del catálogo. Sigue el paso 3 del README para autorizarlo.</p><button class="btn" id="b-salir" style="width:100%">Salir</button></div>';
      $('#b-salir').addEventListener('click', salir);
      return;
    }
    await cargarBase();
    pintarMarco();
    window.addEventListener('hashchange', ruta);
    ruta();
  }

  async function cargarBase() {
    var res = await Promise.all([
      sb.from('representantes').select('*').order('orden'),
      sb.from('config').select('valor').eq('clave', 'general').maybeSingle(),
      sb.from('ubicaciones').select('*').order('provincia').order('municipio')
    ]);
    G.reps = chk(res[0]).data || [];
    G.cfg = Object.assign({}, CC.CONFIG_POR_DEFECTO, (res[1].data && res[1].data.valor) || {});
    G.ubic = chk(res[2]).data || [];
  }

  // ---------------------------------------------------------------- marco y rutas
  var MENU = [
    ['#/panel', 'Panel general'], ['#/nueva', 'Añadir propiedad'], ['#/propiedades', 'Todas las propiedades'],
    ['#/propiedades?estado=publicado', 'Propiedades publicadas'], ['#/propiedades?estado=pendiente', 'Propiedades pendientes'],
    ['#/propiedades?estado=borrador', 'Borradores'], ['#/propiedades?estado=reservado', 'Propiedades reservadas'],
    ['#/propiedades?estado=vendido', 'Propiedades vendidas'], ['#/propiedades?estado=alquilado', 'Propiedades alquiladas'],
    ['#/propiedades?estado=retirado', 'Propiedades retiradas'], ['-'],
    ['#/ubicaciones', 'Categorías y ubicaciones'], ['#/mapa', 'Mapa y ubicación exacta'], ['#/whatsapp', 'Configuración de WhatsApp'],
    ['#/catalogo', 'Configuración del catálogo'], ['#/estadisticas', 'Estadísticas'], ['#/uso-chat', 'Uso del chat'], ['#/clientes-chat', 'Clientes y chats'], ['#/contenido', 'Contenido del sitio'], ['#/compartir', 'Compartir el sitio'], ['-'],
    ['/admin/solicitudes/?tipo=publicar', 'Solicitudes de vendedores'], ['/admin/solicitudes/?tipo=comprar', 'Solicitudes de compradores'],
    ['/admin/solicitudes/?tipo=valoracion', 'Comentarios y valoraciones'], ['/admin/solicitudes/', 'Todas las solicitudes'], ['-'], ['/admin/blog/', 'Blog y artículos'], ['/admin/visitas/', 'Visitas del sitio']
  ];

  function pintarMarco() {
    app.innerHTML = '<header class="a-top"><button class="a-burger" id="a-burger" aria-label="Abrir menú" aria-expanded="false">☰</button>' +
      '<img src="/img/logo.png" alt="" width="72" height="36" style="height:36px;width:auto;mix-blend-mode:lighten" data-quitar-si-error><span class="marca-texto">CasasCuba <em style="color:var(--oro);font-style:normal">Panel</em></span><span class="sp"></span>' +
      '<a class="btn btn-sec btn-peq" href="/" target="_blank" rel="noopener">Ver catálogo</a>' +
      '<button class="btn btn-sec btn-peq" id="a-salir">Salir</button></header>' +
      '<nav class="a-nav" id="a-nav" aria-label="Menú del panel">' + MENU.map(function (m) {
        return m[0] === '-' ? '<hr>' : '<a href="' + m[0] + '" data-h="' + m[0] + '">' + e(m[1]) + '</a>';
      }).join('') + '</nav><main class="a-main" id="vista"></main>';
    // Sin atributos onerror en línea: la CSP del panel los bloquea. El listener se añade aquí.
    $$('img[data-quitar-si-error]').forEach(function (img) { img.addEventListener('error', function () { img.remove(); }); });
    $('#a-burger').addEventListener('click', function () {
      var n = $('#a-nav'); n.classList.toggle('abierto'); $('#a-burger').setAttribute('aria-expanded', String(n.classList.contains('abierto')));
    });
    $('#a-nav').addEventListener('click', function (ev) { if (ev.target.tagName === 'A') $('#a-nav').classList.remove('abierto'); });
    $('#a-salir').addEventListener('click', salir);
  }

  function ruta() {
    if (!$('#vista')) return;
    var h = (location.hash || '#/panel').slice(2), partes = h.split('?'), seg = partes[0].split('/'), p = new URLSearchParams(partes[1] || '');
    var actual = '#/' + h;
    $$('#a-nav a').forEach(function (a) { a.classList.toggle('activo', a.getAttribute('data-h') === actual); });
    window.scrollTo(0, 0);
    var vista = $('#vista');
    vista.innerHTML = '<p class="cargando">Cargando…</p>';
    var vistas = {
      panel: function () { return vistaPanel(); },
      nueva: function () { return vistaForm(null); },
      editar: function () { return vistaForm(seg[1]); },
      propiedades: function () { return vistaLista(p); },
      ubicaciones: vistaUbicaciones, mapa: vistaMapa, whatsapp: vistaWhatsApp, catalogo: vistaCatalogo, estadisticas: vistaEstadisticas, 'uso-chat': vistaUsoChat, 'clientes-chat': vistaClientesChat, contenido: vistaContenido, compartir: vistaCompartir
    };
    var f = vistas[seg[0]] || vistas.panel;
    Promise.resolve().then(f).catch(function (err) { fallo(err); vista.innerHTML = '<p class="aviso-config">No se pudo cargar esta pantalla: ' + e(err.message) + '</p>'; });
  }

  // ---------------------------------------------------------------- estadísticas / panel
  var COLS_LIGERAS = 'id,referencia,titulo,tipo,operacion,estado,municipio,moneda,created_at';
  async function cargarLigeras() { return fetchAll(function () { return sb.from('propiedades').select(COLS_LIGERAS).order('created_at', { ascending: false }); }); }
  function contar(arr, fn) { var o = {}; arr.forEach(function (x) { var k = fn(x); if (k != null && k !== '') o[k] = (o[k] || 0) + 1; }); return o; }
  function barras(obj, etiquetas) {
    var ks = Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }).slice(0, 12);
    if (!ks.length) return '<p class="peq">Sin datos todavía.</p>';
    var max = obj[ks[0]];
    return ks.map(function (k) {
      return '<div class="barra"><span>' + e(etiquetas ? (etiquetas[k] || k) : k) + '</span><div class="pista"><div class="relleno" style="width:' + Math.round(obj[k] / max * 100) + '%"></div></div><span class="n">' + obj[k] + '</span></div>';
    }).join('');
  }
  function tarjetaNum(n, txt, href) { return '<a class="num" href="' + href + '"><b>' + n + '</b><span>' + e(txt) + '</span></a>'; }
  function resumenNums(t) {
    var c = contar(t, function (x) { return x.estado; });
    return '<div class="tarjetas-n">' +
      tarjetaNum(t.length, 'Registradas', '#/propiedades') + tarjetaNum(c.publicado || 0, 'Publicadas', '#/propiedades?estado=publicado') +
      tarjetaNum(c.pendiente || 0, 'Pendientes', '#/propiedades?estado=pendiente') + tarjetaNum(c.reservado || 0, 'Reservadas', '#/propiedades?estado=reservado') +
      tarjetaNum(c.vendido || 0, 'Vendidas', '#/propiedades?estado=vendido') + tarjetaNum(c.alquilado || 0, 'Alquiladas', '#/propiedades?estado=alquilado') + '</div>';
  }
  function listaUltimas(t, n) {
    return t.slice(0, n).map(function (p) {
      return '<p style="margin:0 0 8px"><a href="#/editar/' + e(p.id) + '"><strong>' + e(p.referencia) + '</strong></a> · ' + e(p.titulo) +
        ' <span class="estado-pill estado-' + e(p.estado) + '">' + e(CC.ESTADOS[p.estado]) + '</span> <span class="peq">' + e(fechaCorta(p.created_at)) + '</span></p>';
    }).join('') || '<p class="peq">Todavía no hay propiedades.</p>';
  }

  // Enlaces directos a la configuración de cada servicio (tareas manuales) y comprobación real de la base de datos.
  function bloqueConexiones() {
    return '<div class="panel-bloque" id="conexiones"><h2>Conexiones</h2>' +
      '<p class="ayuda">Cada botón abre la configuración del servicio donde se hacen las tareas manuales (claves, visibilidad, despliegues y accesos).</p>' +
      '<div class="conexiones-lista">' +
      '<a class="btn" href="https://github.com/revanaiintelligence-ai/CasasCuba-/settings" target="_blank" rel="noopener">Configuración de GitHub</a>' +
      '<a class="btn" href="https://supabase.com/dashboard/project/vbteampqboecmibwcuvo/settings/general" target="_blank" rel="noopener">Configuración de Supabase</a>' +
      '<a class="btn btn-sec" href="https://claude.ai/code/session_01HisZRh2SfU3UJQ6MTkHeZE" target="_blank" rel="noopener">Abrir Claude para actualizar la aplicación</a>' +
      '<a class="btn" href="https://dash.cloudflare.com/c4e5c1719d34e6d1c975472ed98c0aa8/workers/services/view/casascuba/production/settings" target="_blank" rel="noopener">Configuración de Cloudflare</a>' +
      '</div>' +
      '<p class="ayuda">Para comprobar la conexión de este panel con la base de datos:</p>' +
      '<p><button type="button" class="btn btn-sec" id="b-probar-sb">Comprobar Supabase</button></p>' +
      '<p id="estado-sb" class="ayuda" aria-live="polite"></p></div>';
  }

  function activarConexiones() {
    var b = $('#b-probar-sb');
    if (!b) return;
    b.addEventListener('click', async function () {
      var out = $('#estado-sb');
      out.textContent = 'Comprobando…';
      try {
        chk(await sb.from('config').select('clave').limit(1));
        out.textContent = 'Conexión correcta con Supabase.';
      } catch (err) {
        out.textContent = 'No se pudo conectar con Supabase: ' + (err && err.message ? traducir(err.message) : 'error desconocido') + '.';
      }
    });
  }

  async function vistaPanel() {
    var t = await cargarLigeras();
    $('#vista').innerHTML = '<h1>Panel general</h1>' + resumenNums(t) +
      '<p><a class="btn" href="#/nueva">+ Añadir propiedad</a></p>' + bloqueConexiones() +
      '<div class="panel-bloque"><h2>Últimas propiedades</h2>' + listaUltimas(t, 6) + '</div>';
    activarConexiones();
  }

  // Uso del chat: llamadas a Gemini por día y resultado (para saber el límite real).
  // ---------------------------------------------------------------- clientes y chats (solo administradores)
  function fechaHora(t) {
    return t ? new Date(t).toLocaleString('es-CU', { timeZone: 'America/Havana', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  }
  // Teléfono con enlaces para llamar y escribir por WhatsApp (solo panel de administrador).
  function contactoCliente(tel) {
    var digitos = String(tel || '').replace(/\D/g, '');
    if (!digitos) return '<span class="peq">sin teléfono</span>';
    var wa = (digitos.length === 8 ? '53' + digitos : digitos);
    return e(tel) + ' <a href="tel:+' + e(wa) + '">Llamar</a> · <a target="_blank" rel="noopener" href="https://wa.me/' + e(wa) + '">WhatsApp</a>';
  }
  async function vistaClientesChat() {
    var id = new URLSearchParams((location.hash.split('?')[1]) || '').get('id');
    var clientes = chk(await sb.from('clientes').select('id,codigo,nombre,telefono,tipo,estado,created_at').order('created_at', { ascending: false }).limit(500)).data || [];
    if (id) return detalleClienteChat(clientes, id);
    var convs = chk(await sb.from('conversaciones').select('cliente_id').order('created_at', { ascending: false }).limit(5000)).data || [];
    var num = {};
    convs.forEach(function (c) { num[c.cliente_id] = (num[c.cliente_id] || 0) + 1; });
    var filas = clientes.map(function (c) {
      return '<tr><td>' + e(c.codigo) + '</td><td>' + e(c.nombre || '') + '</td><td>' + contactoCliente(c.telefono) + '</td><td>' + e(c.tipo || '') + '</td><td>' + e(c.estado || '') + '</td><td>' + e(fechaHora(c.created_at)) + '</td><td>' + (num[c.id] || 0) +
        '</td><td><a href="#/clientes-chat?id=' + e(c.id) + '">Ver chats</a></td></tr>';
    }).join('') || '<tr><td colspan="7">Aún no hay clientes registrados.</td></tr>';
    $('#vista').innerHTML = '<h1>Clientes y chats</h1><p class="peq">Revise qué preguntan los clientes y qué respuesta reciben. Solo visible para administradores.</p>' +
      '<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Cliente</th><th>Nombre</th><th>Teléfono</th><th>Tipo</th><th>Estado</th><th>Registrado</th><th>Conversaciones</th><th></th></tr></thead><tbody>' + filas + '</tbody></table></div>';
  }
  async function detalleClienteChat(clientes, id) {
    var c = clientes.find(function (x) { return x.id === id; });
    var convs = chk(await sb.from('conversaciones').select('id,created_at').eq('cliente_id', id).order('created_at', { ascending: false }).limit(100)).data || [];
    var ids = convs.map(function (x) { return x.id; });
    var msgs = ids.length ? (chk(await sb.from('mensajes').select('conversacion_id,rol,contenido,created_at').in('conversacion_id', ids).order('created_at', { ascending: true }).limit(5000)).data || []) : [];
    var porConv = {};
    msgs.forEach(function (m) { (porConv[m.conversacion_id] = porConv[m.conversacion_id] || []).push(m); });
    var html = convs.map(function (cv) {
      var lista = porConv[cv.id] || [];
      var cuerpo = lista.length ? lista.map(function (m) {
        var quien = m.rol === 'usuario' ? 'Cliente' : 'Asistente';
        return '<div class="chat-adm-msg ' + (m.rol === 'usuario' ? 'cl' : 'as') + '"><p class="mini" style="margin:0 0 4px">' + quien + ' · ' + e(fechaHora(m.created_at)) + '</p><p style="white-space:pre-wrap;margin:0">' + e(m.contenido) + '</p></div>';
      }).join('') : '<p class="peq">Sin mensajes en esta conversación.</p>';
      return '<div class="panel-bloque"><h2>Conversación del ' + e(fechaHora(cv.created_at)) + '</h2>' + cuerpo + '</div>';
    }).join('') || '<p class="peq">Este cliente aún no ha usado el chat.</p>';
    $('#vista').innerHTML = '<h1>' + e(c ? c.codigo + (c.nombre ? ' · ' + c.nombre : '') : 'Cliente') + '</h1>' +
      (c ? '<p>Contacto: ' + contactoCliente(c.telefono) + '</p>' : '') +
      '<p class="peq"><a href="#/clientes-chat">← Volver a clientes y chats</a></p>' + html;
  }

  async function vistaUsoChat() {
    var desde = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    var filas = chk(await sb.from('uso_ia').select('created_at,resultado,tokens_entrada,tokens_salida').gte('created_at', desde).order('created_at', { ascending: false }).limit(5000)).data || [];
    var porDia = {};
    filas.forEach(function (f) {
      var d = new Date(f.created_at).toLocaleDateString('es-CU', { day: '2-digit', month: '2-digit', year: 'numeric' });
      var r = porDia[d] || (porDia[d] = { ok: 0, cuota: 0, saturado: 0, error: 0, tin: 0, tout: 0 });
      r[f.resultado || 'ok'] = (r[f.resultado || 'ok'] || 0) + 1;
      r.tin += f.tokens_entrada || 0; r.tout += f.tokens_salida || 0;
    });
    var filasHtml = Object.keys(porDia).map(function (d) {
      var r = porDia[d];
      return '<tr><td>' + e(d) + '</td><td>' + r.ok + '</td><td>' + r.cuota + '</td><td>' + r.saturado + '</td><td>' + r.error + '</td><td>' + r.tin + '</td><td>' + r.tout + '</td></tr>';
    }).join('') || '<tr><td colspan="7">Aún no hay llamadas registradas.</td></tr>';
    $('#vista').innerHTML = '<h1>Uso del chat</h1>' +
      '<p class="peq">Cada pregunta que llega a Gemini queda anotada: <b>ok</b> = respondió, <b>cuota</b> = límite gratuito agotado (429), <b>saturado</b> = Gemini ocupado (503), <b>error</b> = otro fallo. Para el límite exacto de tu clave revisa <a href="https://aistudio.google.com/rate-limit" target="_blank" rel="noopener">aistudio.google.com/rate-limit</a>.</p>' +
      '<div class="tabla-wrap"><table class="tabla"><thead><tr><th>Día</th><th>ok</th><th>cuota</th><th>saturado</th><th>error</th><th>Tokens entrada</th><th>Tokens salida</th></tr></thead><tbody>' + filasHtml + '</tbody></table></div>';
  }

  async function vistaEstadisticas() {
    var t = await cargarLigeras();
    var disp = t.filter(function (x) { return x.estado === 'publicado'; });
    var porTipo = contar(disp, function (x) { return x.tipo; });
    $('#vista').innerHTML = '<h1>Estadísticas</h1>' + resumenNums(t) +
      '<div class="tarjetas-n">' + tarjetaNum(porTipo.casa || 0, 'Casas disponibles', '#/propiedades?estado=publicado&tipo=casa') +
      tarjetaNum(porTipo.apartamento || 0, 'Apartamentos disponibles', '#/propiedades?estado=publicado&tipo=apartamento') +
      tarjetaNum(porTipo.terreno || 0, 'Terrenos disponibles', '#/propiedades?estado=publicado&tipo=terreno') + '</div>' +
      '<div class="panel-bloque"><h2>Propiedades por estado</h2>' + barras(contar(t, function (x) { return x.estado; }), CC.ESTADOS) + '</div>' +
      '<div class="panel-bloque"><h2>Propiedades por municipio</h2>' + barras(contar(t, function (x) { return x.municipio; })) + '</div>' +
      '<div class="panel-bloque"><h2>Propiedades por moneda</h2>' + barras(contar(t, function (x) { return x.moneda || 'Sin precio'; })) + '</div>' +
      '<div class="panel-bloque"><h2>Últimas propiedades incorporadas</h2>' + listaUltimas(t, 8) + '</div>';
  }

  // ---------------------------------------------------------------- lista de propiedades
  function filtrosDe(p) {
    return { estado: p.get('estado') || '', q: p.get('q') || '', rep: p.get('rep') || '', tipo: p.get('tipo') || '',
      pmin: p.get('pmin') || '', pmax: p.get('pmax') || '', pag: parseInt(p.get('pag') || '0', 10) || 0 };
  }
  function aplicarFiltros(q, f) {
    if (f.estado) q = q.eq('estado', f.estado);
    if (f.tipo) q = q.eq('tipo', f.tipo);
    if (f.rep) q = q.eq('representante_id', f.rep);
    var mn = numOrNull(f.pmin), mx = numOrNull(f.pmax);
    if (mn != null && !isNaN(mn)) q = q.gte('precio', mn);
    if (mx != null && !isNaN(mx)) q = q.lte('precio', mx);
    var b = CC.sanitizarBusqueda(f.q);
    if (b) q = q.or('referencia.ilike.*' + b + '*,titulo.ilike.*' + b + '*,municipio.ilike.*' + b + '*,zona.ilike.*' + b + '*');
    return q;
  }

  function filaProp(p) {
    var img = fotoPrincipalUrl(p), rep = G.reps.filter(function (r) { return r.id === p.representante_id; })[0];
    var pub = esPublica(p);
    return '<div class="fila-prop" data-id="' + e(p.id) + '" data-ref="' + e(p.referencia) + '" data-estado="' + e(p.estado) + '">' +
      '<div class="mini-foto">' + (img ? '<img src="' + e(img) + '" alt="" loading="lazy">' : '') + '</div>' +
      '<div><h3>' + e(p.referencia) + ' · ' + e(p.titulo) + '</h3>' +
      '<p class="peq" style="margin:0">' + e(CC.TIPOS[p.tipo]) + ' en ' + e(CC.OPERACIONES[p.operacion].toLowerCase()) + ' · ' + e(CC.ubicacionCorta(p)) + '</p>' +
      '<p style="margin:2px 0"><strong>' + e(CC.formatoPrecio(p.precio, p.moneda)) + '</strong> ' +
      '<span class="estado-pill estado-' + e(p.estado) + '">' + e(CC.ESTADOS[p.estado]) + '</span>' + (p.destacada ? ' <span class="etq etq-oro">Destacada</span>' : '') + '</p>' +
      '<p class="peq" style="margin:0">' + (rep ? 'Representante: ' + e(rep.nombre) + ' · ' : '') + 'Actualizada ' + e(fechaCorta(p.updated_at)) + '</p></div>' +
      '<div class="acciones">' +
      '<a class="btn btn-peq" href="#/editar/' + e(p.id) + '">Editar</a>' +
      '<select class="est" data-act="estado" aria-label="Cambiar estado">' + opts(CC.ESTADOS, p.estado) + '</select>' +
      (pub ? '<a class="btn btn-sec btn-peq" href="/p/' + e(p.referencia) + '" target="_blank" rel="noopener">Ver ficha</a>' : '') +
      '<button class="btn btn-sec btn-peq" data-act="copiar-enlace">Copiar enlace</button>' +
      '<button class="btn btn-sec btn-peq" data-act="copiar-desc">Copiar descripción</button>' +
      '<button class="btn btn-sec btn-peq" data-act="duplicar">Duplicar</button>' +
      (pub ? '<a class="btn btn-sec btn-peq" href="/p/' + e(p.referencia) + '?imprimir=1" target="_blank" rel="noopener">PDF</a>' : '') +
      '<button class="btn btn-peligro btn-peq" data-act="eliminar">Eliminar</button></div></div>';
  }

  async function vistaLista(params) {
    var f = filtrosDe(params);
    var sel = '*,fotos(path,thumb_path,principal,orden)';
    var q = aplicarFiltros(sb.from('propiedades').select(sel, { count: 'exact' }), f)
      .order('updated_at', { ascending: false })
      .order('principal', { referencedTable: 'fotos', ascending: false }).order('orden', { referencedTable: 'fotos', ascending: true })
      .limit(1, { referencedTable: 'fotos' })
      .range(f.pag * PAG, f.pag * PAG + PAG - 1);
    var r = chk(await q);
    var total = r.count || 0, paginas = Math.max(1, Math.ceil(total / PAG));
    var titulo = f.estado ? 'Propiedades – ' + CC.ESTADOS[f.estado] : 'Todas las propiedades';
    $('#vista').innerHTML = '<h1>' + e(titulo) + '</h1>' +
      '<form class="f-linea" id="f-lista">' +
      '<div><label for="s-q">Buscar (referencia, municipio, zona, título)</label><input id="s-q" type="search" value="' + e(f.q) + '"></div>' +
      '<div><label for="s-estado">Estado</label><select id="s-estado">' + opts(CC.ESTADOS, f.estado, 'Todos') + '</select></div>' +
      '<div><label for="s-tipo">Tipo</label><select id="s-tipo">' + opts(CC.TIPOS, f.tipo, 'Todos') + '</select></div>' +
      '<div><label for="s-rep">Representante</label><select id="s-rep"><option value="">Todos</option>' + G.reps.map(function (x) { return '<option value="' + e(x.id) + '"' + (f.rep === x.id ? ' selected' : '') + '>' + e(x.nombre) + '</option>'; }).join('') + '</select></div>' +
      '<div><label for="s-pmin">Precio desde</label><input id="s-pmin" type="number" min="0" value="' + e(f.pmin) + '"></div>' +
      '<div><label for="s-pmax">Precio hasta</label><input id="s-pmax" type="number" min="0" value="' + e(f.pmax) + '"></div>' +
      '<div><button class="btn" type="submit" style="width:100%">Filtrar</button></div></form>' +
      '<p class="peq">' + total + ' propiedad' + (total === 1 ? '' : 'es') + ' · <button class="btn btn-sec btn-peq" id="b-csv">Exportar a CSV (Excel)</button></p>' +
      ((r.data || []).map(filaProp).join('') || '<p class="vacio">No hay propiedades con estos filtros.</p>') +
      '<div class="pag"><button class="btn btn-sec btn-peq" id="p-ant"' + (f.pag <= 0 ? ' disabled' : '') + '>← Anterior</button><span>Página ' + (f.pag + 1) + ' de ' + paginas + '</span><button class="btn btn-sec btn-peq" id="p-sig"' + (f.pag + 1 >= paginas ? ' disabled' : '') + '>Siguiente →</button></div>';

    function ir(extra) {
      var n = new URLSearchParams();
      var v = { q: $('#s-q').value.trim(), estado: $('#s-estado').value, tipo: $('#s-tipo').value, rep: $('#s-rep').value, pmin: $('#s-pmin').value, pmax: $('#s-pmax').value };
      Object.keys(extra || {}).forEach(function (k) { v[k] = extra[k]; });
      Object.keys(v).forEach(function (k) { if (v[k] !== '' && v[k] != null && v[k] !== 0) n.set(k, v[k]); });
      location.hash = '#/propiedades' + (n.toString() ? '?' + n.toString() : '');
    }
    $('#f-lista').addEventListener('submit', function (ev) { ev.preventDefault(); ir({ pag: 0 }); });
    $('#p-ant').addEventListener('click', function () { ir({ pag: f.pag - 1 }); });
    $('#p-sig').addEventListener('click', function () { ir({ pag: f.pag + 1 }); });
    $('#b-csv').addEventListener('click', function () { exportarCSV(f).catch(fallo); });
    $('#vista').onclick = accionesLista;
    $('#vista').onchange = function (ev) { if (ev.target.getAttribute('data-act') === 'estado') cambiarEstado(ev.target); };
  }

  async function accionesLista(ev) {
    var b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
    var fila = b.closest('.fila-prop'), id = fila.getAttribute('data-id'), ref = fila.getAttribute('data-ref'), act = b.getAttribute('data-act');
    try {
      if (act === 'copiar-enlace') copiarConAviso(enlaceDe(ref), 'Enlace copiado: ' + enlaceDe(ref));
      else if (act === 'copiar-desc') {
        var d = chk(await sb.from('propiedades').select('titulo,descripcion,precio,moneda,municipio,zona').eq('id', id).single()).data;
        copiarConAviso(d.descripcion || d.titulo, d.descripcion ? 'Descripción copiada.' : 'Esta propiedad no tiene descripción; se copió el título.');
      }
      else if (act === 'duplicar') await duplicar(id);
      else if (act === 'eliminar') await eliminar(id, ref, fila);
    } catch (err) { fallo(err); }
  }

  async function cambiarEstado(selEl) {
    var fila = selEl.closest('.fila-prop'), id = fila.getAttribute('data-id'), ref = fila.getAttribute('data-ref'), nuevo = selEl.value;
    try {
      chk(await sb.from('propiedades').update({ estado: nuevo }).eq('id', id));
      fila.setAttribute('data-estado', nuevo);
      toast(ref + ': ' + CC.ESTADOS[nuevo] + (CC.ESTADOS_PUBLICOS.indexOf(nuevo) > -1 ? ' · enlace activo' : ''));
      ruta();
    } catch (err) { fallo(err); ruta(); }
  }

  async function duplicar(id) {
    var o = chk(await sb.from('propiedades').select('*').eq('id', id).single()).data;
    ['id', 'referencia', 'created_at', 'updated_at', 'publicada_at'].forEach(function (k) { delete o[k]; });
    o.titulo = o.titulo + ' (copia)'; o.estado = 'borrador'; o.destacada = false;
    // La copia es una propiedad nueva: no hereda el nivel de verificación (solo se asigna a mano) ni las fotos de la original.
    o.verificacion = null; o.enlaces_fotos = []; o.enlaces_videos = [];
    var n = chk(await sb.from('propiedades').insert(o).select().single()).data;
    toast('Copia creada como borrador: ' + n.referencia + ' (sin fotografías ni nivel de verificación).');
    location.hash = '#/editar/' + n.id;
  }

  async function eliminar(id, ref, fila) {
    if (!window.confirm('¿Eliminar definitivamente la propiedad ' + ref + ' y todas sus fotografías?\n\nEsta acción no se puede deshacer. Si solo quieres ocultarla, cámbiala a "Retirado".')) return;
    var fotos = chk(await sb.from('fotos').select('path,thumb_path').eq('propiedad_id', id)).data || [];
    chk(await sb.from('propiedades').delete().eq('id', id));
    var rutas = []; fotos.forEach(function (f) { if (f.path) rutas.push(f.path); if (f.thumb_path) rutas.push(f.thumb_path); });
    if (rutas.length) { try { await sb.storage.from('fotos').remove(rutas); } catch (x) { console.warn(x); } }
    toast('Propiedad ' + ref + ' eliminada.');
    ruta();
  }

  // CSV con ; y BOM para que Excel en español lo abra en columnas
  var CSV_COLS = ['referencia', 'titulo', 'tipo', 'operacion', 'estado', 'provincia', 'municipio', 'zona', 'direccion', 'precio', 'moneda', 'negociable',
    'habitaciones', 'banos', 'superficie_construida', 'superficie_terreno', 'plantas', 'verificacion', 'representante', 'whatsapp', 'enlace', 'creada', 'actualizada'];
  async function exportarCSV(f) {
    toast('Preparando archivo…');
    var filas = await fetchAll(function () { return aplicarFiltros(sb.from('propiedades').select('*'), f).order('referencia'); });
    function cel(v) {
      v = v == null ? '' : String(v);
      if (/^[=@\t\r]|^[+\-][^\d\s]/.test(v)) v = "'" + v; // evita que Excel ejecute fórmulas escritas en un texto
      return /[;"\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    }
    var lineas = [CSV_COLS.join(';')];
    filas.forEach(function (p) {
      var rep = G.reps.filter(function (r) { return r.id === p.representante_id; })[0] || {};
      var o = Object.assign({}, p, {
        tipo: CC.TIPOS[p.tipo], operacion: CC.OPERACIONES[p.operacion], estado: CC.ESTADOS[p.estado], negociable: p.negociable ? 'Sí' : 'No',
        verificacion: p.verificacion ? CC.VERIFICACION[p.verificacion] : '', representante: rep.nombre || '', whatsapp: CC.normalizarWhatsApp(p.whatsapp_override || rep.whatsapp || ''),
        enlace: enlaceDe(p.referencia), creada: p.created_at, actualizada: p.updated_at
      });
      lineas.push(CSV_COLS.map(function (c) { return cel(o[c]); }).join(';'));
    });
    var blob = new Blob(['\ufeff' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'casascuba-propiedades-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    toast(filas.length + ' propiedades exportadas.');
  }

  // ---------------------------------------------------------------- imágenes (optimización en el navegador)
  function cargarImagen(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return viaImg(file); });
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); ok(im); };
      im.onerror = function () { URL.revokeObjectURL(u); no(new Error('No se pudo leer la imagen "' + file.name + '".')); };
      im.src = u;
    });
  }
  // Marca de agua: logotipo dorado en la esquina inferior derecha (28 % del ancho) sobre una tarjeta oscura suave.
  // Con tarjeta = true (foto con otro logotipo) va una tarjeta negra opaca pegada a la esquina, con filete dorado.
  var LOGO_IMG = null;
  function cargarLogo() {
    if (LOGO_IMG) return Promise.resolve(LOGO_IMG);
    return new Promise(function (ok, no) {
      var im = new Image();
      im.onload = function () { LOGO_IMG = im; ok(im); };
      im.onerror = function () { no(new Error('No se pudo cargar el logotipo de la marca de agua.')); };
      im.src = '/img/logo-casascuba.png';
    });
  }
  function dibujarMarca(ctx, W, H, logo, tarjeta) {
    if (!tarjeta) {
      var lw = Math.round(W * 0.28), lh = Math.round(logo.height * lw / logo.width), p = Math.round(W * 0.025), m = Math.round(W * 0.03);
      var cw = lw + 2 * p, ch = lh + 2 * p, x0 = W - cw - m, y0 = H - ch - m;
      ctx.fillStyle = 'rgba(10,10,10,0.6)'; ctx.fillRect(x0, y0, cw, ch);
      ctx.drawImage(logo, x0 + p, y0 + p, lw, lh);
    } else {
      var lw2 = Math.round(W * 0.30 * 0.93), lh2 = Math.round(logo.height * lw2 / logo.width), p2 = Math.round(W * 0.30 * 0.035);
      var cw2 = lw2 + 2 * p2, ch2 = lh2 + 2 * p2, x2 = W - cw2, y2 = H - ch2;
      ctx.fillStyle = 'rgba(14,14,14,0.92)'; ctx.fillRect(x2, y2, cw2, ch2);
      ctx.fillStyle = '#d4af37'; ctx.fillRect(x2, y2, cw2, Math.max(2, Math.round(W * 0.003)));
      ctx.drawImage(logo, x2 + p2, y2 + p2, lw2, lh2);
    }
  }
  function redimensionar(img, max, calidad, marca) {
    var w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    if (marca) dibujarMarca(ctx, c.width, c.height, marca.logo, marca.tarjeta);
    return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('No se pudo comprimir la imagen.')); }, 'image/jpeg', calidad); });
  }
  async function prepararFoto(file, tarjeta) {
    var img = await cargarImagen(file);
    var marca = { logo: await cargarLogo(), tarjeta: !!tarjeta };
    var full = await redimensionar(img, 1600, 0.82, marca), thumb = await redimensionar(img, 480, 0.78, marca);
    if (img.close) img.close();
    return { full: full, thumb: thumb, original: file };
  }
  function uid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  // ---------------------------------------------------------------- formulario de propiedad
  function sugerencias() {
    var provs = {}, muns = {}, zonas = {};
    G.ubic.forEach(function (u) { provs[u.provincia] = 1; muns[u.municipio] = 1; if (u.zona) zonas[u.zona] = 1; });
    function dl(id, o) { return '<datalist id="' + id + '">' + Object.keys(o).sort().map(function (k) { return '<option value="' + e(k) + '">'; }).join('') + '</datalist>'; }
    return dl('dl-prov', provs) + dl('dl-mun', muns) + dl('dl-zona', zonas);
  }
  function fld(id, label, val, o) {
    o = o || {};
    var t = o.tipo || 'text';
    if (t === 'textarea') return '<div class="' + (o.ancho === false ? '' : 'ancho') + '"><label for="f-' + id + '">' + e(label) + '</label><textarea id="f-' + id + '" rows="' + (o.filas || 4) + '">' + e(val == null ? '' : val) + '</textarea>' + (o.ayuda ? '<p class="ayuda">' + e(o.ayuda) + '</p>' : '') + '</div>';
    return '<div><label for="f-' + id + '">' + e(label) + (o.req ? ' *' : '') + '</label><input id="f-' + id + '" type="' + t + '" value="' + e(val == null ? '' : val) + '"' +
      (o.list ? ' list="' + o.list + '"' : '') + (t === 'number' ? ' min="0" step="any" inputmode="decimal"' : '') + (o.ph ? ' placeholder="' + e(o.ph) + '"' : '') + (o.req ? ' required' : '') + '>' + (o.ayuda ? '<p class="ayuda">' + e(o.ayuda) + '</p>' : '') + '</div>';
  }
  function lista(arr) { return arr.reduce(function (o, v) { o[v] = v; return o; }, {}); }
  function chkf(id, label, val) { return '<label class="chk"><input type="checkbox" id="f-' + id + '"' + (val ? ' checked' : '') + '> ' + e(label) + '</label>'; }

  async function vistaForm(id) {
    var p = {};
    FORM = { id: id, fotos: [], quitadas: [], ocupado: false, renders: { comercial: null, familiar: null } };
    if (id) {
      p = chk(await sb.from('propiedades').select('*,fotos(*)').eq('id', id).single()).data;
      FORM.prevRenders = { comercial: p.render_comercial_path, familiar: p.render_familiar_path };
      (p.fotos || []).sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); }).forEach(function (f) {
        FORM.fotos.push({ key: f.id, id: f.id, path: f.path, thumb_path: f.thumb_path, url: CC.fotoUrl(ENV.supabaseUrl, f.thumb_path || f.path), principal: !!f.principal });
      });
      FORM.ref = p.referencia;
    } else {
      p = { tipo: 'casa', operacion: 'venta', estado: 'borrador', moneda: 'USD', negociable: false, otras_caracteristicas: [], enlaces_fotos: [], enlaces_videos: [] };
    }
    if (FORM.fotos.length && !FORM.fotos.some(function (f) { return f.principal; })) FORM.fotos[0].principal = true;

    var v = $('#vista');
    v.innerHTML = '<h1>' + (id ? 'Editar propiedad ' + e(p.referencia) : 'Añadir propiedad') + '</h1>' +
      (id ? '<p class="peq" id="fechas-prop">Creada: ' + e(fechaHora(p.created_at)) + ' · Última actualización: ' + e(fechaHora(p.updated_at)) + '</p>' : '') + sugerencias() +
      '<form id="f-prop" novalidate>' +
      '<details class="form-sec" open><summary>1. Identificación</summary><div class="form-cuerpo">' +
        '<div><label>Referencia</label><div class="ref-fija">' + (id ? e(p.referencia) : 'Automática al guardar') + '</div><p class="ayuda">No cambia nunca, aunque edites el precio.</p></div>' +
        '<div class="ancho">' + fld('titulo', 'Título de la propiedad', p.titulo, { req: true, ph: 'Ej.: Casa de 3 cuartos con patio en Miramar' }) + '</div>' +
        '<div><label for="f-tipo">Tipo de inmueble *</label><select id="f-tipo">' + opts(CC.TIPOS, p.tipo) + '</select></div>' +
        '<div><label for="f-operacion">Operación *</label><select id="f-operacion">' + opts(CC.OPERACIONES, p.operacion) + '</select></div>' +
        '<div><label for="f-estado">Estado de publicación</label><select id="f-estado">' + opts(CC.ESTADOS, p.estado) + '</select></div>' +
        '<div><label for="f-verificacion">Nivel de verificación (lo asigna solo el administrador)</label><select id="f-verificacion">' + opts(CC.VERIFICACION, p.verificacion || '', 'Sin nivel asignado') + '</select></div>' +
        '<div><label for="f-representante_id">Representante asignado</label><select id="f-representante_id">' + repsOpts(p.representante_id) + '</select></div>' +
        fld('whatsapp_override', 'Otro número de WhatsApp (opcional)', p.whatsapp_override, { tipo: 'tel', ph: '+53 5xxxxxxx', ayuda: 'Si lo rellenas, tiene prioridad sobre el del representante.' }) +
        chkf('destacada', 'Mostrar como destacada en el inicio', p.destacada) +
      '</div></details>' +
      '<details class="form-sec" open><summary>2. Ubicación</summary><div class="form-cuerpo"><p class="ayuda ancho" style="margin:0">Los campos de ubicación, los criterios comerciales y los familiares se muestran en la ficha pública y se usan en el texto para redes.</p>' +
        fld('provincia', 'Provincia', p.provincia, { list: 'dl-prov' }) + fld('municipio', 'Municipio', p.municipio, { list: 'dl-mun' }) + fld('zona', 'Zona o reparto', p.zona, { list: 'dl-zona' }) +
        fld('direccion', 'Dirección o ubicación descriptiva', p.direccion, { tipo: 'textarea', filas: 2, ayuda: 'Se muestra en la ficha pública. No escribas datos privados del propietario.' }) +
        fld('referencias_localizacion', 'Referencias de localización', p.referencias_localizacion, { tipo: 'textarea', filas: 2, ayuda: 'Ej.: cerca del parque, a 2 cuadras de la avenida…' }) +
        fld('criterios_comerciales', 'Criterios comerciales', p.criterios_comerciales, { tipo: 'textarea', filas: 2, ayuda: 'Se muestra en la ficha pública y en el texto para redes. Ej.: apta para inversión, precio negociable, entrega rápida.' }) +
        fld('criterios_familiares', 'Criterios familiares', p.criterios_familiares, { tipo: 'textarea', filas: 2, ayuda: 'Se muestra en la ficha pública y en el texto para redes. Ej.: cerca de escuelas, barrio tranquilo, espacio para niños.' }) +
      '</div></details>' +
      '<details class="form-sec" open><summary>3. Información económica</summary><div class="form-cuerpo">' +
        fld('precio', 'Precio solicitado', p.precio, { tipo: 'number' }) +
        '<div><label for="f-moneda">Moneda</label><select id="f-moneda">' + opts(CC.MONEDAS.reduce(function (o, m) { o[m] = m; return o; }, {}), p.moneda || 'USD', 'Sin moneda') + '</select><p class="ayuda">El precio se muestra tal cual, sin conversiones.</p></div>' +
        chkf('negociable', 'Precio negociable', p.negociable) +
        fld('condiciones_negociacion', 'Observaciones sobre la negociación', p.condiciones_negociacion, { tipo: 'textarea', filas: 2 }) +
      '</div></details>' +
      '<details class="form-sec"><summary>4. Características</summary><div class="form-cuerpo">' +
        fld('habitaciones', 'Habitaciones', p.habitaciones, { tipo: 'number' }) + fld('banos', 'Baños', p.banos, { tipo: 'number' }) +
        fld('superficie_construida', 'Superficie construida (m²)', p.superficie_construida, { tipo: 'number' }) + fld('superficie_terreno', 'Superficie del terreno (m²)', p.superficie_terreno, { tipo: 'number' }) +
        fld('plantas', 'Plantas', p.plantas, { tipo: 'number' }) +
        '<div class="chk-grupo">' + Object.keys(CC.CARACT_BOOL).map(function (k) { return chkf(k, CC.CARACT_BOOL[k], p[k]); }).join('') + '</div>' +
        Object.keys(CC.CARACT_TEXTO).map(function (k) { return fld(k, CC.CARACT_TEXTO[k], p[k], { ph: k === 'agua' ? 'Ej.: acueducto + cisterna' : '' }); }).join('') +
        fld('otras_caracteristicas', 'Otras características', (p.otras_caracteristicas || []).join('\n'), { tipo: 'textarea', filas: 3, ayuda: 'Una por línea.' }) +
      '</div></details>' +
      '<details class="form-sec" id="sec-construccion"><summary>5. Construcción y clasificación</summary><div class="form-cuerpo">' +
        '<div id="w-biplanta"><label for="f-biplanta_nivel">Biplanta: nivel que se ofrece</label><select id="f-biplanta_nivel">' + opts(CC.BIPLANTA_NIVEL, p.biplanta_nivel, 'Sin especificar') + '</select></div>' +
        '<div id="w-destino"><label for="f-destino_edificio">Destino del edificio *</label><select id="f-destino_edificio">' + opts(CC.DESTINO_EDIFICIO, p.destino_edificio, 'Sin especificar') + '</select></div>' +
        fld('unidades_edificio', 'Número de apartamentos o unidades del edificio', p.unidades_edificio, { tipo: 'number', ancho: false }) +
        fld('anio_construccion', 'Año de construcción', p.anio_construccion, { tipo: 'number', ph: 'Ej.: 1958', ancho: false }) +
        '<div><label for="f-anio_construccion_tipo">Precisión del año de construcción</label><select id="f-anio_construccion_tipo">' + opts(CC.ANIO_TIPO, p.anio_construccion_tipo, 'Sin especificar') + '</select><p class="ayuda">Si no se conoce el año, elija «Año desconocido». No se deduce automáticamente.</p></div>' +
        fld('anio_remodelacion', 'Año de última remodelación', p.anio_remodelacion, { tipo: 'number', ph: 'Ej.: 2019', ancho: false }) +
        '<div><label for="f-estilo_arquitectonico">Estilo arquitectónico</label><select id="f-estilo_arquitectonico">' + opts(lista(CC.ESTILOS), p.estilo_arquitectonico, 'Sin especificar') + '</select></div>' +
        '<div><label for="f-calidad_constructiva">Calidad constructiva</label><select id="f-calidad_constructiva">' + opts(CC.CALIDAD, p.calidad_constructiva, 'Sin especificar') + '</select></div>' +
        '<div class="ancho"><label for="f-estado_conservacion">Estado de conservación</label><select id="f-estado_conservacion">' + opts(lista(CC.CONSERVACION), p.estado_conservacion, 'Sin especificar') + '</select></div>' +
      '</div></details>' +
      '<details class="form-sec"><summary>5. Descripción</summary><div class="form-cuerpo"><p class="ayuda ancho" style="margin:0">Todo lo que escribas en este apartado se muestra en la ficha pública.</p>' +
        fld('descripcion', 'Descripción completa', p.descripcion, { tipo: 'textarea', filas: 7 }) +
        fld('caracteristicas_principales', 'Características principales', p.caracteristicas_principales, { tipo: 'textarea', filas: 3 }) +
        fld('ventajas_ubicacion', 'Ventajas de la ubicación', p.ventajas_ubicacion, { tipo: 'textarea', filas: 3 }) +
        fld('condiciones_particulares', 'Condiciones particulares', p.condiciones_particulares, { tipo: 'textarea', filas: 3 }) +
        fld('observaciones', 'Observaciones adicionales', p.observaciones, { tipo: 'textarea', filas: 3, ayuda: 'Visible para los compradores. No escribas aquí notas internas.' }) +
      '</div></details>' +
      '<details class="form-sec"><summary>5b. Versión en inglés (opcional)</summary><div class="form-cuerpo">' +
        '<p class="ayuda ancho" style="margin:0">Si no escribes nada aquí, la ficha en inglés muestra el texto en español con aviso. Solo se muestra la versión en inglés cuando marques la casilla de revisión.</p>' +
        fld('titulo_en', 'Título (inglés)', p.titulo_en, { ph: 'Ej.: 3-bedroom house with patio in Miramar' }) +
        fld('referencias_localizacion_en', 'Referencias de localización (inglés)', p.referencias_localizacion_en, { tipo: 'textarea', filas: 2 }) +
        fld('criterios_comerciales_en', 'Criterios comerciales (inglés)', p.criterios_comerciales_en, { tipo: 'textarea', filas: 2 }) +
        fld('criterios_familiares_en', 'Criterios familiares (inglés)', p.criterios_familiares_en, { tipo: 'textarea', filas: 2 }) +
        fld('condiciones_negociacion_en', 'Observaciones sobre la negociación (inglés)', p.condiciones_negociacion_en, { tipo: 'textarea', filas: 2 }) +
        fld('descripcion_en', 'Descripción completa (inglés)', p.descripcion_en, { tipo: 'textarea', filas: 7 }) +
        fld('caracteristicas_principales_en', 'Características principales (inglés)', p.caracteristicas_principales_en, { tipo: 'textarea', filas: 3 }) +
        fld('ventajas_ubicacion_en', 'Ventajas de la ubicación (inglés)', p.ventajas_ubicacion_en, { tipo: 'textarea', filas: 3 }) +
        fld('condiciones_particulares_en', 'Condiciones particulares (inglés)', p.condiciones_particulares_en, { tipo: 'textarea', filas: 3 }) +
        fld('observaciones_en', 'Observaciones adicionales (inglés)', p.observaciones_en, { tipo: 'textarea', filas: 3 }) +
        chkf('traduccion_revisada', 'Traducción revisada (mostrar en inglés)', p.traduccion_revisada) +
      '</div></details>' +
      '<details class="form-sec" open id="sec-fotos"><summary>6. Fotografías</summary><div class="form-cuerpo">' +
        '<div class="subir"><label class="btn btn-sec" for="f-archivos">📷 Añadir fotos desde la galería</label><input id="f-archivos" type="file" accept="image/jpeg,image/png,image/webp" multiple>' +
          '<label class="peq" style="margin-left:10px"><input id="f-tarjeta" type="checkbox"> Foto con otro logotipo (tarjeta negra)</label>' +
        '<p class="ayuda">Puedes elegir varias a la vez (JPG, PNG o WebP). Se reducen automáticamente antes de subirse. Usa ◀ ▶ para cambiar el orden y ★ para la principal.</p><p class="progreso" id="prog"></p></div>' +
        '<button type="button" class="btn btn-sec btn-peq" id="b-calidad">🔍 Revisar calidad de fotos</button><p class="ayuda" id="calidad-info"></p>' +
        '<div class="fotos-grid" id="fotos-grid"></div>' +
        '<div class="renders"><h3>Renders ilustrativos (opcional)</h3><p class="ayuda">Una imagen modernizada por criterio. Aparece en el catálogo y en la ficha con la leyenda «Recreación ilustrativa». No sustituye las fotos reales. JPG, PNG o WebP, máximo 5 MB.</p>' +
        ['comercial', 'familiar'].map(function (c) {
          var etiq = c === 'comercial' ? 'Render criterio comercial' : 'Render criterio familiar';
          var actual = c === 'comercial' ? p.render_comercial_path : p.render_familiar_path;
          return '<div class="f-linea"><div><label for="f-render-' + c + '">' + etiq + '</label><input id="f-render-' + c + '" type="file" accept="image/jpeg,image/png,image/webp">' +
            '<p class="ayuda" id="render-info-' + c + '">' + (actual ? 'Tiene render guardado.' : 'Sin render.') + '</p>' +
            '<label class="chk"><input type="checkbox" id="f-render-quitar-' + c + '"> Quitar render actual</label></div></div>';
        }).join('') + '</div>' +
        fld('enlaces_fotos', 'Enlaces a carpetas externas de fotografías (opcional)', (p.enlaces_fotos || []).join('\n'), { tipo: 'textarea', filas: 2, ayuda: 'Un enlace por línea (Google Drive, Dropbox…). Aparecen en la ficha como "Más fotografías".' }) +
        fld('enlaces_videos', 'Enlaces de videos (opcional)', (p.enlaces_videos || []).join('\n'), { tipo: 'textarea', filas: 2, ayuda: 'Un enlace por línea (YouTube, Google Drive, Dropbox…). Aparecen en la ficha como "Videos".' }) +
      '</div></details>' +
      '<p class="error-txt" id="f-err" role="alert"></p>' +
      '<div class="barra-guardar">' +
        '<a class="btn btn-sec" href="#/propiedades">Cancelar</a>' +
        '<button type="button" class="btn btn-sec" id="b-copiar-desc">Copiar descripción</button>' +
        (id ? '<button type="button" class="btn btn-sec" id="b-copiar-enlace">Copiar enlace</button>' : '') +
        '<button type="button" class="btn btn-sec" id="b-guardar">Guardar</button>' +
        '<button type="button" class="btn btn-publicar" id="b-publicar">PUBLICAR</button></div></form>';

    pintarFotos();
    $('#f-archivos').addEventListener('change', onArchivos);
    ['comercial', 'familiar'].forEach(function (c) {
      $('#f-render-' + c).addEventListener('change', function (ev) { FORM.renders[c] = ev.target.files && ev.target.files[0] || null; });
    });
    $('#fotos-grid').addEventListener('click', onFotoAcc);
    $('#b-calidad').addEventListener('click', revisarCalidad);
    $('#b-guardar').addEventListener('click', function () { guardar(false); });
    $('#b-publicar').addEventListener('click', function () { guardar(true); });
    $('#b-copiar-desc').addEventListener('click', function () { var d = $('#f-descripcion').value.trim(); copiarConAviso(d || $('#f-titulo').value, 'Descripción copiada.'); });
    if (id) $('#b-copiar-enlace').addEventListener('click', function () { copiarConAviso(enlaceDe(FORM.ref), 'Enlace copiado: ' + enlaceDe(FORM.ref)); });
    $('#f-prop').addEventListener('submit', function (ev) { ev.preventDefault(); });
    function ajustarTipoConstruccion() {
      var t = $('#f-tipo').value;
      $('#w-biplanta').hidden = t !== 'biplanta';
      $('#w-destino').hidden = t !== 'edificio';
      $('#f-unidades_edificio').closest('div').hidden = t !== 'edificio';
    }
    $('#f-tipo').addEventListener('change', ajustarTipoConstruccion);
    ajustarTipoConstruccion();
  }

  function pintarFotos() {
    var g = $('#fotos-grid'); if (!g) return;
    g.innerHTML = FORM.fotos.map(function (f, i) {
      return '<div class="foto-tile' + (f.principal ? ' es-principal' : '') + '" data-key="' + e(f.key) + '"><img src="' + e(f.url) + '" alt="Fotografía ' + (i + 1) + '">' +
        (f.principal ? '<span class="etq etq-oro">Principal</span>' : '') +
        '<div class="foto-acc"><button type="button" data-fa="izq" aria-label="Mover antes">◀</button><button type="button" data-fa="der" aria-label="Mover después">▶</button>' +
        '<button type="button" data-fa="princ">★ Principal</button><button type="button" class="rojo" data-fa="del">Quitar</button></div></div>';
    }).join('');
  }
  // Revisa brillo, nitidez y repetición de las fotos guardadas. Los resultados los usa el conector MCP.
  async function revisarCalidad() {
    var info = $('#calidad-info'), btn = $('#b-calidad');
    var guardadas = FORM.fotos.filter(function (f) { return !f.nueva && f.id; });
    if (!guardadas.length) { info.textContent = 'Guarde primero la propiedad para revisar sus fotos.'; return; }
    btn.disabled = true;
    try {
      var mod = await import('/js/fotos-calidad.mjs');
      for (var i = 0; i < guardadas.length; i++) {
        info.textContent = 'Revisando ' + (i + 1) + ' de ' + guardadas.length + '…';
        var f = guardadas[i];
        var m = await mod.analizarUrl(CC.fotoUrl(ENV.supabaseUrl, f.thumb_path || f.path));
        chk(await sb.from('fotos').update({ analisis: m }).eq('id', f.id));
      }
      info.textContent = 'Listo: ' + guardadas.length + ' fotos revisadas.';
    } catch (x) { info.textContent = 'No se pudo revisar: ' + x.message; }
    finally { btn.disabled = false; }
  }
  function onFotoAcc(ev) {
    var b = ev.target.closest('[data-fa]'); if (!b) return;
    var key = b.closest('.foto-tile').getAttribute('data-key'), i = FORM.fotos.findIndex(function (f) { return f.key === key; }), a = b.getAttribute('data-fa'), L = FORM.fotos;
    if (a === 'izq' && i > 0) { var t = L[i]; L[i] = L[i - 1]; L[i - 1] = t; }
    else if (a === 'der' && i < L.length - 1) { var t2 = L[i]; L[i] = L[i + 1]; L[i + 1] = t2; }
    else if (a === 'princ') { L.forEach(function (f) { f.principal = false; }); L[i].principal = true; }
    else if (a === 'del') {
      var q = L.splice(i, 1)[0];
      if (q.id) FORM.quitadas.push(q); else if (q.url && q.url.indexOf('blob:') === 0) URL.revokeObjectURL(q.url);
      if (q.principal && L.length) L[0].principal = true;
    }
    pintarFotos();
  }
  async function onArchivos(ev) {
    var files = Array.prototype.slice.call(ev.target.files || []); ev.target.value = '';
    var ok = files.filter(function (f) { return /^image\/(jpeg|png|webp)$/.test(f.type); });
    if (ok.length < files.length) toast((files.length - ok.length) + ' archivo(s) ignorados: solo se admiten JPG, PNG y WebP.', true);
    for (var i = 0; i < ok.length; i++) {
      $('#prog').textContent = 'Preparando foto ' + (i + 1) + ' de ' + ok.length + '…';
      try {
        var r = await prepararFoto(ok[i], $('#f-tarjeta') && $('#f-tarjeta').checked);
        FORM.fotos.push({ key: uid(), nueva: true, blobFull: r.full, blobThumb: r.thumb, blobOriginal: r.original, url: URL.createObjectURL(r.thumb), principal: FORM.fotos.length === 0 });
        pintarFotos();
      } catch (err) { fallo(err); }
    }
    $('#prog').textContent = ok.length ? 'Listo. Pulsa Guardar o PUBLICAR para subirlas.' : '';
  }

  function V(id) { var el = $('#f-' + id); return el ? el.value : ''; }
  function leerForm() {
    var errs = [], o = {};
    o.titulo = V('titulo').trim(); if (!o.titulo) errs.push('Escribe el título de la propiedad.');
    o.tipo = V('tipo'); o.operacion = V('operacion'); o.estado = V('estado');
    o.verificacion = V('verificacion') ? parseInt(V('verificacion'), 10) : null;
    o.representante_id = V('representante_id') || null;
    o.whatsapp_override = strOrNull(V('whatsapp_override'));
    if (o.whatsapp_override && CC.normalizarWhatsApp(o.whatsapp_override).length < 8) errs.push('El número de WhatsApp adicional no parece válido.');
    o.destacada = $('#f-destacada').checked;
    ['provincia', 'municipio', 'zona', 'direccion', 'referencias_localizacion', 'criterios_comerciales', 'criterios_familiares', 'condiciones_negociacion', 'agua', 'electricidad', 'climatizacion', 'mobiliario', 'seguridad', 'respaldo_energetico',
      'descripcion', 'caracteristicas_principales', 'ventajas_ubicacion', 'condiciones_particulares', 'observaciones',
      'titulo_en', 'referencias_localizacion_en', 'criterios_comerciales_en', 'criterios_familiares_en', 'condiciones_negociacion_en',
      'descripcion_en', 'caracteristicas_principales_en', 'ventajas_ubicacion_en', 'condiciones_particulares_en', 'observaciones_en'].forEach(function (k) { o[k] = strOrNull(V(k)); });
    o.traduccion_revisada = $('#f-traduccion_revisada').checked;
    ['precio', 'habitaciones', 'banos', 'superficie_construida', 'superficie_terreno', 'plantas'].forEach(function (k) {
      var n = numOrNull(V(k));
      if (n !== null && (isNaN(n) || n < 0)) { errs.push('Revisa el número del campo «' + k.replace(/_/g, ' ') + '».'); n = null; }
      if (['habitaciones', 'banos', 'plantas'].indexOf(k) > -1 && n !== null) n = Math.round(n);
      o[k] = n;
    });
    var anioMax = new Date().getFullYear() + 1;
    [['anio_construccion', 'año de construcción'], ['anio_remodelacion', 'año de remodelación']].forEach(function (c) {
      var n = numOrNull(V(c[0]));
      if (n !== null && (isNaN(n) || Math.round(n) !== n || n < 1500 || n > anioMax)) { errs.push('Revisa el ' + c[1] + ' (entre 1500 y ' + anioMax + ').'); n = null; }
      o[c[0]] = n;
    });
    o.anio_construccion_tipo = V('anio_construccion_tipo') || null;
    if (o.anio_construccion_tipo === 'desconocido') o.anio_construccion = null;
    o.estilo_arquitectonico = V('estilo_arquitectonico') || null;
    o.calidad_constructiva = V('calidad_constructiva') || null;
    o.estado_conservacion = V('estado_conservacion') || null;
    o.biplanta_nivel = o.tipo === 'biplanta' ? (V('biplanta_nivel') || null) : null;
    o.destino_edificio = o.tipo === 'edificio' ? (V('destino_edificio') || null) : null;
    if (o.tipo === 'edificio') {
      var un = numOrNull(V('unidades_edificio'));
      if (un !== null && (isNaN(un) || un < 0 || Math.round(un) !== un)) { errs.push('El número de unidades del edificio no es válido.'); un = null; }
      o.unidades_edificio = un;
    } else o.unidades_edificio = null;
    if (o.tipo === 'edificio' && !o.destino_edificio) errs.push('Elija el destino del edificio.');
    o.moneda = V('moneda') || null;
    if (o.precio != null && !o.moneda) errs.push('Elige la moneda del precio.');
    o.negociable = $('#f-negociable').checked;
    Object.keys(CC.CARACT_BOOL).forEach(function (k) { o[k] = $('#f-' + k).checked; });
    o.otras_caracteristicas = V('otras_caracteristicas').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    var enl = V('enlaces_fotos').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    o.enlaces_fotos = enl.map(CC.urlSegura).filter(Boolean);
    if (o.enlaces_fotos.length < enl.length) errs.push('Algún enlace de fotografías no es válido (debe empezar por http:// o https://).');
    var vid = V('enlaces_videos').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    o.enlaces_videos = vid.map(CC.urlSegura).filter(Boolean);
    if (o.enlaces_videos.length < vid.length) errs.push('Algún enlace de video no es válido (debe empezar por http:// o https://).');
    return { fila: o, errs: errs };
  }

  async function guardar(publicar) {
    if (FORM.ocupado) return;
    var r = leerForm(), err = $('#f-err'); err.textContent = '';
    if (publicar) r.fila.estado = 'publicado';
    if (r.errs.length) { err.textContent = r.errs.join(' '); err.scrollIntoView({ block: 'center' }); return; }
    if (publicar && !FORM.fotos.length && !window.confirm('Esta propiedad no tiene fotografías. ¿Publicarla de todos modos?')) return;
    FORM.ocupado = true; $$('.barra-guardar .btn').forEach(function (b) { b.disabled = true; });
    var prog = $('#prog');
    try {
      prog.textContent = 'Guardando datos…';
      var res;
      if (FORM.id) res = chk(await sb.from('propiedades').update(r.fila).eq('id', FORM.id).select().single());
      else res = chk(await sb.from('propiedades').insert(r.fila).select().single());
      var prop = res.data; FORM.id = prop.id; FORM.ref = prop.referencia;
      await sincronizarFotos(prop.id, prog);
      await sincronizarRenders(prop.id, prog);
      prog.textContent = '';
      if (publicar || esPublica(prop)) mostrarExito(prop);
      else { toast('Guardado: ' + prop.referencia + ' (' + CC.ESTADOS[prop.estado] + ').'); location.hash = '#/propiedades?estado=' + prop.estado; }
    } catch (x) {
      fallo(x); err.textContent = 'No se pudo completar el guardado: ' + x.message + (FORM.id ? ' Los datos ya guardados se conservan; puedes reintentar.' : '');
    } finally {
      FORM.ocupado = false; $$('.barra-guardar .btn').forEach(function (b) { b.disabled = false; });
    }
  }

  var TIPOS_RENDER = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  async function sincronizarRenders(propId, prog) {
    for (var c of ['comercial', 'familiar']) {
      var col = 'render_' + c + '_path', quitar = !!($('#f-render-quitar-' + c) && $('#f-render-quitar-' + c).checked), archivo = FORM.renders[c];
      if (!archivo && !quitar) continue;
      var previo = (FORM.prevRenders || {})[c];
      if (archivo) {
        var ext = TIPOS_RENDER[archivo.type];
        if (!ext) throw new Error('El render debe ser JPG, PNG o WebP.');
        if (archivo.size > 5 * 1024 * 1024) throw new Error('El render supera 5 MB. Reduzca su tamaño e intente de nuevo.');
        prog.textContent = 'Subiendo render ' + c + '…';
        var ruta = propId + '/renders/' + c + '-' + uid() + '.' + ext;
        chk(await sb.storage.from('fotos').upload(ruta, archivo, { contentType: archivo.type, cacheControl: '31536000', upsert: false }));
        chk(await sb.from('propiedades').update({ [col]: ruta }).eq('id', propId));
        if (previo) { try { await sb.storage.from('fotos').remove([previo]); } catch (x) { console.warn(x); } }
      } else if (quitar) {
        chk(await sb.from('propiedades').update({ [col]: null }).eq('id', propId));
        if (previo) { try { await sb.storage.from('fotos').remove([previo]); } catch (x) { console.warn(x); } }
      }
      FORM.renders[c] = null;
    }
  }

  async function sincronizarFotos(propId, prog) {
    // 1) quitadas
    for (var i = 0; i < FORM.quitadas.length; i++) {
      var q = FORM.quitadas[i];
      chk(await sb.from('fotos').delete().eq('id', q.id));
      var rutas = [q.path, q.thumb_path].filter(Boolean);
      if (rutas.length) { try { await sb.storage.from('fotos').remove(rutas); } catch (x) { console.warn(x); } }
    }
    FORM.quitadas = [];
    // 2) nuevas
    var nuevas = FORM.fotos.filter(function (f) { return f.nueva; });
    for (var j = 0; j < nuevas.length; j++) {
      var f = nuevas[j], base = propId + '/' + uid();
      prog.textContent = 'Guardando original ' + (j + 1) + ' de ' + nuevas.length + '…';
      // Original sin marca en bucket privado (solo administradores). Se sube primero: si falla, no queda nada publicado.
      var extO = f.blobOriginal.type === 'image/png' ? 'png' : (f.blobOriginal.type === 'image/webp' ? 'webp' : 'jpg');
      chk(await sb.storage.from('fotos-originales').upload(base + '_orig.' + extO, f.blobOriginal, { contentType: f.blobOriginal.type, upsert: false }));
      prog.textContent = 'Subiendo foto ' + (j + 1) + ' de ' + nuevas.length + '…';
      chk(await sb.storage.from('fotos').upload(base + '.jpg', f.blobFull, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }));
      chk(await sb.storage.from('fotos').upload(base + '_t.jpg', f.blobThumb, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }));
      var ins = chk(await sb.from('fotos').insert({ propiedad_id: propId, path: base + '.jpg', thumb_path: base + '_t.jpg', orden: 9999, principal: false, alt: null }).select().single()).data;
      if (f.url && f.url.indexOf('blob:') === 0) URL.revokeObjectURL(f.url);
      f.id = ins.id; f.path = ins.path; f.thumb_path = ins.thumb_path; f.nueva = false; f.key = ins.id; f.url = CC.fotoUrl(ENV.supabaseUrl, ins.thumb_path);
      delete f.blobFull; delete f.blobThumb;
    }
    // 3) orden y principal
    if (FORM.fotos.length) {
      prog.textContent = 'Ordenando fotografías…';
      chk(await sb.from('fotos').update({ principal: false }).eq('propiedad_id', propId));
      for (var k = 0; k < FORM.fotos.length; k++) {
        chk(await sb.from('fotos').update({ orden: k, principal: !!FORM.fotos[k].principal }).eq('id', FORM.fotos[k].id));
      }
    }
  }

  function mostrarExito(prop) {
    var url = enlaceDe(prop.referencia), publica = esPublica(prop);
    var texto = prop.titulo + '\n' + CC.formatoPrecio(prop.precio, prop.moneda) + ' · ' + CC.ubicacionCorta(prop) + '\n' + url;
    $('#vista').innerHTML = '<div class="exito"><h1>' + (publica ? '¡Propiedad publicada!' : 'Guardada') + '</h1>' +
      '<p>' + e(prop.referencia) + ' · ' + e(prop.titulo) + '</p><div class="enlace" id="ex-enlace">' + e(url) + '</div>' +
      '<p class="peq">Este enlace ya funciona. Envíalo a cualquier comprador: verá fotos, precio y el botón de WhatsApp.</p>' +
      '<div class="btns"><button class="btn" id="x-copiar">Copiar enlace</button>' +
      '<a class="btn btn-wa" id="x-wa" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(texto) + '">Enviar por WhatsApp</a>' +
      '<button class="btn btn-sec" id="x-compartir" hidden>Compartir…</button>' +
      '<a class="btn btn-sec" href="' + e(url) + '" target="_blank" rel="noopener">Abrir la ficha pública</a>' +
      '<a class="btn btn-sec" href="#/editar/' + e(prop.id) + '">Seguir editando</a>' +
      '<a class="btn btn-sec" href="#/nueva">Añadir otra propiedad</a></div></div>';
    $('#x-copiar').addEventListener('click', function () { copiarConAviso(url, 'Enlace copiado.'); });
    if (navigator.share) { var b = $('#x-compartir'); b.hidden = false; b.addEventListener('click', function () { navigator.share({ title: prop.titulo, text: texto, url: url }).catch(function () {}); }); }
  }

  // ---------------------------------------------------------------- mapa (ubicación exacta privada)
  // La ubicación exacta solo se guarda en ubicacion_exacta (solo administradoras, por RLS).
  // En propiedades solo se guarda un punto aproximado (lat_aprox/lng_aprox) a menos de 300 m del exacto.
  var LEAFLET_JS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
  var LEAFLET_CSS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
  var RADIO_M = 300;
  var leafletCarga = null;

  function cargarLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletCarga) return leafletCarga;
    leafletCarga = new Promise(function (ok, bad) {
      var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET_CSS; document.head.appendChild(css);
      var js = document.createElement('script'); js.src = LEAFLET_JS;
      js.onload = function () { ok(window.L); };
      js.onerror = function () { leafletCarga = null; bad(new Error('No se pudo cargar el mapa. Revisa la conexión.')); };
      document.head.appendChild(js);
    });
    return leafletCarga;
  }

  function metrosEntre(a, b) {
    var dLat = (a.lat - b.lat) * 111320, dLng = (a.lng - b.lng) * 111320 * Math.cos(a.lat * Math.PI / 180);
    return Math.sqrt(dLat * dLat + dLng * dLng);
  }

  // Punto aleatorio dentro de un círculo de RADIO_M alrededor del exacto (el exacto siempre queda dentro).
  function aproximar(p) {
    var r = RADIO_M * 0.9 / 111320, ang = Math.random() * 2 * Math.PI, d = r * Math.sqrt(Math.random());
    return {
      lat: +(p.lat + d * Math.sin(ang)).toFixed(5),
      lng: +(p.lng + d * Math.cos(ang) / Math.cos(p.lat * Math.PI / 180)).toFixed(5)
    };
  }

  async function vistaMapa() {
    var props = await fetchAll(function () {
      return sb.from('propiedades').select('id,referencia,titulo,lat_aprox,lng_aprox').order('created_at', { ascending: false });
    });
    $('#vista').innerHTML = '<h1>Mapa y ubicación</h1>' +
      '<p class="peq">Solo tú ves el punto exacto. El público verá un círculo de ' + RADIO_M + ' m que lo contiene. Elige una propiedad y haz clic en el mapa para marcar el punto (puedes arrastrar el marcador).</p>' +
      '<label for="m-prop">Propiedad</label>' +
      '<select id="m-prop"><option value="">Elige una propiedad…</option>' + props.map(function (p) {
        return '<option value="' + e(p.id) + '">' + e(p.referencia + ' · ' + (p.titulo || '')) + (p.lat_aprox != null ? ' ✓' : '') + '</option>';
      }).join('') + '</select>' +
      '<div id="m-mapa" style="height:420px;margin:12px 0;border-radius:8px;position:relative;z-index:0"></div>' +
      '<p id="m-estado" class="peq">Sin punto marcado.</p>' +
      '<div class="acciones"><button class="btn" id="m-guardar" type="button" disabled>Guardar ubicación</button></div>';

    var L = await cargarLeaflet();
    var mapa = L.map('m-mapa').setView([21.5, -79.5], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);

    var marcador = null, circulo = null, punto = null, propId = null, propAprox = null;

    function pintarCirculo() {
      if (circulo) { circulo.remove(); circulo = null; }
      if (propAprox) circulo = L.circle([propAprox.lat, propAprox.lng], { radius: RADIO_M, color: '#c9a646', fillOpacity: 0.15 }).addTo(mapa);
    }
    function poner(lat, lng) {
      punto = { lat: lat, lng: lng };
      if (marcador) marcador.setLatLng([lat, lng]);
      else {
        marcador = L.marker([lat, lng], { draggable: true }).addTo(mapa);
        marcador.on('dragend', function () { var ll = marcador.getLatLng(); poner(ll.lat, ll.lng); });
      }
      $('#m-estado').textContent = 'Punto exacto: ' + lat.toFixed(5) + ', ' + lng.toFixed(5) + ' (sin guardar)';
      $('#m-guardar').disabled = !propId;
    }
    mapa.on('click', function (ev) { if (propId) poner(ev.latlng.lat, ev.latlng.lng); });

    $('#m-prop').addEventListener('change', async function (ev) {
      propId = ev.target.value || null;
      var fila = props.find(function (p) { return p.id === propId; });
      propAprox = fila && fila.lat_aprox != null ? { lat: fila.lat_aprox, lng: fila.lng_aprox } : null;
      punto = null; if (marcador) { marcador.remove(); marcador = null; }
      pintarCirculo();
      $('#m-guardar').disabled = true;
      if (!propId) { $('#m-estado').textContent = 'Sin punto marcado.'; return; }
      try {
        var r = chk(await sb.from('ubicacion_exacta').select('latitud,longitud').eq('propiedad_id', propId).maybeSingle());
        if (r.data) { poner(r.data.latitud, r.data.longitud); mapa.setView([r.data.latitud, r.data.longitud], 16); }
        else { $('#m-estado').textContent = 'Sin ubicación guardada. Haz clic en el mapa.'; if (propAprox) mapa.setView([propAprox.lat, propAprox.lng], 15); }
        $('#m-guardar').disabled = !punto && !propId;
      } catch (err) { fallo(err); }
    });

    $('#m-guardar').addEventListener('click', async function () {
      if (!propId || !punto) return;
      var btn = $('#m-guardar'); btn.disabled = true;
      try {
        chk(await sb.from('ubicacion_exacta').upsert({
          propiedad_id: propId, latitud: punto.lat, longitud: punto.lng, actualizada_at: new Date().toISOString()
        }, { onConflict: 'propiedad_id' }));
        // El aproximado solo se recalcula si no existe o si el exacto nuevo quedó fuera del círculo.
        var aprox = propAprox;
        if (!aprox || metrosEntre(aprox, punto) > RADIO_M * 0.9) aprox = aproximar(punto);
        chk(await sb.from('propiedades').update({ lat_aprox: aprox.lat, lng_aprox: aprox.lng }).eq('id', propId));
        var fila = props.find(function (p) { return p.id === propId; });
        if (fila) { fila.lat_aprox = aprox.lat; fila.lng_aprox = aprox.lng; }
        propAprox = aprox; pintarCirculo();
        $('#m-estado').textContent = 'Guardado. Punto exacto solo para ti; círculo público aproximado de ' + RADIO_M + ' m.';
        toast('Ubicación guardada.');
      } catch (err) { fallo(err); }
      btn.disabled = false;
    });
  }

  // ---------------------------------------------------------------- ubicaciones
  async function vistaUbicaciones() {
    await cargarBase();
    $('#vista').innerHTML = '<h1>Categorías y ubicaciones</h1>' +
      '<div class="panel-bloque"><h2>Tipos de inmueble</h2><p class="peq">Categorías fijas del catálogo:</p><p>' + Object.keys(CC.TIPOS).map(function (k) { return '<span class="etq">' + e(CC.TIPOS[k]) + '</span> '; }).join('') + '</p></div>' +
      '<div class="panel-bloque"><h2>Ubicaciones sugeridas</h2><p class="peq">Aparecen como sugerencias al escribir en el formulario de propiedades. También puedes escribir ubicaciones nuevas directamente en la propiedad.</p>' +
      '<form class="f-linea" id="f-ubic"><div><label for="u-prov">Provincia</label><input id="u-prov" required></div><div><label for="u-mun">Municipio</label><input id="u-mun" required></div><div><label for="u-zona">Zona o reparto (opcional)</label><input id="u-zona"></div><div><button class="btn" type="submit" style="width:100%">Añadir</button></div></form>' +
      '<table class="tabla"><thead><tr><th>Provincia</th><th>Municipio</th><th>Zona</th><th></th></tr></thead><tbody>' +
      (G.ubic.map(function (u) { return '<tr><td>' + e(u.provincia) + '</td><td>' + e(u.municipio) + '</td><td>' + e(u.zona || '—') + '</td><td><button class="btn btn-peligro btn-peq" data-del="' + e(u.id) + '">Quitar</button></td></tr>'; }).join('') || '<tr><td colspan="4" class="peq">Aún no hay ubicaciones.</td></tr>') +
      '</tbody></table></div>';
    $('#f-ubic').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      try {
        chk(await sb.from('ubicaciones').insert({ provincia: $('#u-prov').value.trim(), municipio: $('#u-mun').value.trim(), zona: strOrNull($('#u-zona').value) }));
        toast('Ubicación añadida.'); ruta();
      } catch (x) { fallo(x); }
    });
    $('#vista').onclick = async function (ev) {
      var b = ev.target.closest('[data-del]'); if (!b) return;
      try { chk(await sb.from('ubicaciones').delete().eq('id', b.getAttribute('data-del'))); ruta(); } catch (x) { fallo(x); }
    };
  }

var BLOG_ARTICULOS = [{"ruta": "/blog/assess-home-construction-condition-before-negotiating/", "titulo": "How to Assess a Home's Construction Condition Before Negotiating"}, {"ruta": "/blog/atencion-compradores-visitas-presenciales-casascuba/", "titulo": "Cómo atendemos a compradores y organizamos las visitas"}, {"ruta": "/blog/buyer-support-property-viewings-casascuba/", "titulo": "How We Assist Buyers and Organize Property Viewings"}, {"ruta": "/blog/buying-in-playa-or-vedado-havana/", "titulo": "Buying in Playa or Vedado: Differences in Setting, Property Types and Needs"}, {"ruta": "/blog/buying-property-cuba-from-abroad-preparation/", "titulo": "Buying Property in Cuba from Abroad: Preparing Before You Travel or Negotiate"}, {"ruta": "/blog/calidad-cartera-inmobiliaria-casascuba/", "titulo": "Por qué priorizamos la calidad de la cartera inmobiliaria"}, {"ruta": "/blog/casas-en-venta-la-habana-comparar-miramar-siboney-playa-vedado/", "titulo": "Casas en venta en La Habana: cómo comparar Miramar, Siboney, Playa y Vedado"}, {"ruta": "/blog/casascuba-havana-residential-market/", "titulo": "CasasCuba and Havana's Residential Market: Our Area of Specialization"}, {"ruta": "/blog/casascuba-mercado-residencial-la-habana-especializacion/", "titulo": "CasasCuba y el mercado residencial de La Habana: nuestra especialización"}, {"ruta": "/blog/casascuba-real-estate-quienes-somos/", "titulo": "CasasCuba Real Estate: quiénes somos y qué hacemos"}, {"ruta": "/blog/casascuba-real-estate-who-we-are/", "titulo": "CasasCuba Real Estate: Who We Are and What We Do"}, {"ruta": "/blog/casascuba-role-real-estate-negotiation/", "titulo": "CasasCuba's Role in a Real Estate Negotiation"}, {"ruta": "/blog/como-captamos-y-presentamos-propiedades-casascuba/", "titulo": "Cómo captamos y presentamos propiedades en CasasCuba"}, {"ruta": "/blog/como-trabajamos-metodologia-gestion-inmobiliaria/", "titulo": "Cómo trabajamos: nuestra metodología de gestión inmobiliaria"}, {"ruta": "/blog/como-valorar-vivienda-alto-valor-la-habana-factores/", "titulo": "Cómo valorar una vivienda de alto valor en La Habana: factores que deben analizarse"}, {"ruta": "/blog/comprar-propiedad-cuba-desde-extranjero-preparacion/", "titulo": "Comprar una propiedad en Cuba desde el extranjero: preparación antes de viajar o negociar"}, {"ruta": "/blog/comprar-vivienda-playa-o-vedado-la-habana/", "titulo": "Comprar en Playa o Vedado: diferencias de entorno, tipologías y necesidades"}, {"ruta": "/blog/documentos-revisar-antes-comprar-vivienda-cuba/", "titulo": "Documentos que conviene revisar antes de comprar una vivienda en Cuba"}, {"ruta": "/blog/documents-to-review-before-buying-home-cuba/", "titulo": "Documents to Review Before Buying a Home in Cuba"}, {"ruta": "/blog/etapas-gestion-inmobiliaria-primer-contacto-compraventa/", "titulo": "Del primer contacto a la compraventa: cómo trabaja una gestión inmobiliaria organizada"}, {"ruta": "/blog/evaluar-estado-constructivo-casa-antes-negociar/", "titulo": "Cómo evaluar el estado constructivo de una casa antes de negociar"}, {"ruta": "/blog/from-first-contact-to-sale-real-estate-management/", "titulo": "From First Contact to Sale: How Organized Real Estate Management Works"}, {"ruta": "/blog/homes-for-sale-havana-miramar-siboney-playa-vedado/", "titulo": "Homes for Sale in Havana: Comparing Miramar, Siboney, Playa and Vedado"}, {"ruta": "/blog/how-casascuba-acquires-presents-properties/", "titulo": "How CasasCuba Acquires and Presents Properties"}, {"ruta": "/blog/how-we-work-real-estate-management-methodology/", "titulo": "How We Work: Our Real Estate Management Methodology"}, {"ruta": "/blog/miramar-siboney-comparar-residencia-alto-estandar/", "titulo": "Miramar y Siboney: qué comparar al buscar una residencia de alto estándar"}, {"ruta": "/blog/miramar-siboney-high-standard-home-comparison/", "titulo": "Miramar and Siboney: What to Compare When Looking for a High-Standard Home"}, {"ruta": "/blog/papel-casascuba-negociacion-inmobiliaria/", "titulo": "El papel de CasasCuba durante la negociación inmobiliaria"}, {"ruta": "/blog/preguntas-antes-visitar-propiedad-cuba/", "titulo": "Qué preguntas hacer antes de visitar una propiedad en Cuba"}, {"ruta": "/blog/preparar-presentar-propiedad-mercado-casascuba/", "titulo": "Cómo preparamos y presentamos una propiedad al mercado"}, {"ruta": "/blog/prepare-present-property-market-casascuba/", "titulo": "How We Prepare and Present a Property to the Market"}, {"ruta": "/blog/propiedades-verificadas-compromiso-informacion-clara/", "titulo": "Propiedades verificadas: nuestro compromiso con la información clara"}, {"ruta": "/blog/quality-of-casascuba-property-portfolio/", "titulo": "Why We Prioritize the Quality of Our Property Portfolio"}, {"ruta": "/blog/que-significa-propiedad-verificada-cuba-niveles/", "titulo": "Qué significa que una propiedad esté verificada: niveles y alcance de la comprobación"}, {"ruta": "/blog/questions-before-viewing-property-cuba/", "titulo": "Questions to Ask Before Viewing a Property in Cuba"}, {"ruta": "/blog/relacion-propietarios-gestion-comunicacion-seguimiento/", "titulo": "La relación con los propietarios: gestión, comunicación y seguimiento"}, {"ruta": "/blog/valuing-high-value-home-havana-factors/", "titulo": "Valuing a High-Value Home in Havana: Factors to Analyze"}, {"ruta": "/blog/verified-properties-clear-information-casascuba/", "titulo": "Verified Properties: Our Commitment to Clear Information"}, {"ruta": "/blog/what-verified-property-means-casascuba/", "titulo": "What Does a Verified Property Mean? Levels and Scope of Verification"}, {"ruta": "/blog/working-with-property-owners-casascuba/", "titulo": "Working with Property Owners: Management, Communication and Follow-Up"}];
  // ---------------------------------------------------------------- contenido del sitio (fotos y textos)
  async function leerSitio() {
    var r = await sb.from('config').select('valor').eq('clave', 'sitio').maybeSingle();
    chk(r);
    return (r.data && r.data.valor) || {};
  }
  async function guardarSitio(parcial) {
    var actual = await leerSitio();
    var nuevo = Object.assign({}, actual, parcial);
    chk(await sb.from('config').upsert({ clave: 'sitio', valor: nuevo, updated_at: new Date().toISOString() }));
    return nuevo;
  }
  function reducirImagen(file, max) {
    return new Promise(function (ok, bad) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : bad(new Error('No se pudo preparar la imagen.')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error('No se pudo leer la imagen.')); };
      img.src = url;
    });
  }
  async function subirFotoSitio(file, carpeta) {
    var blob = await reducirImagen(file, 1600);
    var ruta = 'sitio/' + carpeta + '/' + Date.now() + '.jpg';
    chk(await sb.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }));
    return sb.storage.from('fotos').getPublicUrl(ruta).data.publicUrl;
  }
  function archivoDe(id) { var i = document.getElementById(id); return i && i.files && i.files[0] ? i.files[0] : null; }

  // ---------------------------------------------------------------- compartir el sitio
  async function vistaCompartir() {
    var url = origen() + '/';
    var imagen = origen() + '/img/portada-patio-hd.jpg';
    var canal = G.cfg.whatsapp_canal || '';
    var texto = 'CasasCuba Real Estate · Gestión inmobiliaria en Cuba.\nPropiedades verificadas y gestión profesional.\nExplore nuestro catálogo: ' + url;
    var enc = encodeURIComponent;
    $('#vista').innerHTML = '<h1>Compartir el sitio</h1>' +
      '<p class="peq">Comparta la portada y el enlace en sus canales. Cada botón abre la red correspondiente; el enlace y el texto se copian con un clic.</p>' +
      '<div class="panel-bloque"><h2>Portada</h2><div class="comp-vista"><img src="/img/portada-patio-hd.jpg" alt="Portada de CasasCuba"></div>' +
        '<p style="margin-top:12px"><a class="btn btn-sec" href="' + e(imagen) + '" download>Descargar imagen de la portada</a></p></div>' +
      '<div class="panel-bloque"><h2>Enlace del sitio</h2>' +
        '<div class="f-linea"><div><label for="c-url">Enlace (copiable)</label><input id="c-url" readonly value="' + e(url) + '"></div>' +
        '<div><button class="btn btn-sec" id="c-copiar-url" type="button">Copiar enlace</button></div></div></div>' +
      '<div class="panel-bloque"><h2>Texto para compartir</h2><p class="peq">Incluye el enlace; cópielo tal cual para Facebook, Revolico, Instagram o donde lo necesite.</p>' +
        '<textarea id="c-texto" rows="4" readonly>' + e(texto) + '</textarea>' +
        '<p style="margin-top:12px"><button class="btn" id="c-copiar-texto" type="button">Copiar texto con enlace</button></p></div>' +
      '<div class="panel-bloque"><h2>Canales</h2><div class="comp-canales">' +
        '<a class="btn btn-sec" target="_blank" rel="noopener" href="' + e('https://wa.me/?text=' + enc(texto)) + '">WhatsApp (chats y estados)</a>' +
        '<a class="btn btn-sec" target="_blank" rel="noopener" href="' + e('https://www.facebook.com/sharer/sharer.php?u=' + enc(url)) + '">Facebook</a>' +
        (canal
          ? '<button class="btn btn-sec" id="c-canal" type="button">Canal de WhatsApp (copia el texto y abre el canal)</button>'
          : '<p class="aviso-config">Para el canal de WhatsApp, guarde su enlace en Configuración de WhatsApp.</p>') +
        '<a class="btn btn-sec" target="_blank" rel="noopener" href="' + e('mailto:?subject=' + enc('CasasCuba Real Estate') + '&body=' + enc(texto)) + '">Correo electrónico</a>' +
        '<button class="btn btn-sec" id="c-copiar-ig" type="button">Instagram (copia el texto)</button>' +
        '<button class="btn btn-sec" id="c-copiar-rev" type="button">Revolico (copia el texto)</button>' +
      '</div><p class="mini" style="margin-top:12px">Instagram no permite compartir enlaces desde esta página: descargue la imagen, súbala como publicación y pegue el texto en la descripción.</p></div>';
    $('#c-copiar-url').addEventListener('click', function () { copiar(url).then(function () { toast('Enlace copiado.'); }, fallo); });
    $('#c-copiar-texto').addEventListener('click', function () { copiar(texto).then(function () { toast('Texto copiado.'); }, fallo); });
    $('#c-copiar-ig').addEventListener('click', function () { copiar(texto).then(function () { toast('Texto copiado. Péguelo en Instagram.'); }, fallo); });
    $('#c-copiar-rev').addEventListener('click', function () { copiar(texto).then(function () { toast('Texto copiado. Péguelo en Revolico.'); }, fallo); });
    if (canal) $('#c-canal').addEventListener('click', function () { copiar(texto).then(function () { toast('Texto copiado. Se abre el canal.'); window.open(canal, '_blank', 'noopener'); }, fallo); });
  }

  async function vistaContenido() {
    var s = await leerSitio();
    var car = (s.carrusel || []).slice(0, 5);
    while (car.length < 5) car.push({});
    var bf = s.blog_fotos || {};
    var opcionesArt = '<option value="">Elige un artículo</option>' + BLOG_ARTICULOS.map(function (a) {
      return '<option value="' + e(a.ruta) + '">' + e(a.titulo) + '</option>';
    }).join('');
    $('#vista').innerHTML = '<h1>Contenido del sitio</h1>' +
      '<p class="peq">Cambia fotos y textos de la portada, el carrusel del blog, Sobre nosotros y las fotos de cada artículo. Las fotos se reducen automáticamente.</p>' +

      '<div class="panel-bloque"><h2>Portada</h2>' +
      '<div class="f-linea"><div><label for="s-hero-t">Título principal</label><input id="s-hero-t" maxlength="120" value="' + e(s.hero_titulo || '') + '" placeholder="CasasCuba Real Estate Propiedades Verificadas"></div></div>' +
      (s.hero_foto ? '<p><img src="' + e(s.hero_foto) + '" alt="" style="max-width:260px;border-radius:8px"></p>' : '') +
      '<div class="f-linea"><div><label for="s-hero-f">Foto principal (horizontal)</label><input id="s-hero-f" type="file" accept="image/*"></div></div>' +
      '<p><button class="btn" type="button" id="s-hero-g">Guardar portada</button></p></div>' +

      '<div class="panel-bloque"><h2>Carrusel del blog (portada)</h2><p class="peq">Hasta 5 tarjetas. Si dejas una vacía no se muestra. Si no guardas ninguna, se usan los artículos de siempre.</p>' +
      car.map(function (c, i) {
        return '<div class="panel-sub" style="border-top:1px solid #ddd;padding-top:10px;margin-top:10px"><strong>Tarjeta ' + (i + 1) + '</strong>' +
          '<div class="f-linea"><div><label for="c-url-' + i + '">Artículo</label><select id="c-url-' + i + '">' +
          BLOG_ARTICULOS.map(function (a) { return '<option value="' + e(a.ruta) + '"' + (a.ruta === c.url ? ' selected' : '') + '>' + e(a.titulo) + '</option>'; }).join('').replace('<option', '<option value=""></option><option') +
          '</select></div></div>' +
          '<div class="f-linea"><div><label for="c-tit-' + i + '">Título en la tarjeta</label><input id="c-tit-' + i + '" maxlength="120" value="' + e(c.titulo || '') + '"></div>' +
          '<div><label for="c-txt-' + i + '">Frase corta</label><input id="c-txt-' + i + '" maxlength="140" value="' + e(c.texto || '') + '"></div></div>' +
          '<div class="f-linea"><div><label for="c-foto-' + i + '">Foto (opcional)</label><input id="c-foto-' + i + '" type="file" accept="image/*">' +
          (c.foto ? '<p class="peq"><img src="' + e(c.foto) + '" alt="" style="max-width:120px;border-radius:6px"></p>' : '') + '</div></div></div>';
      }).join('') +
      '<p><button class="btn" type="button" id="s-car-g">Guardar carrusel</button></p></div>' +

      '<div class="panel-bloque"><h2>Sobre nosotros</h2>' +
      (s.nosotros_foto ? '<p><img src="' + e(s.nosotros_foto) + '" alt="" style="max-width:200px;border-radius:8px"></p>' : '') +
      '<div class="f-linea"><div><label for="s-nos-f">Foto del equipo principal</label><input id="s-nos-f" type="file" accept="image/*"></div></div>' +
      '<div class="f-linea"><div><label for="s-lic">Texto de licencia</label><textarea id="s-lic" rows="2" maxlength="400">' + e(s.licencia_texto || '') + '</textarea></div></div>' +
      '<p><button class="btn" type="button" id="s-nos-g">Guardar Sobre nosotros</button></p></div>' +

      '<div class="panel-bloque"><h2>Foto de cada artículo</h2><p class="peq">Elige un artículo, sube su foto y pulsa Guardar. La foto aparece debajo del título.</p>' +
      '<div class="f-linea"><div><label for="b-art">Artículo</label><select id="b-art">' + opcionesArt + '</select></div>' +
      '<div><label for="b-foto">Foto</label><input id="b-foto" type="file" accept="image/*"></div></div>' +
      '<p><button class="btn" type="button" id="b-g">Guardar foto del artículo</button> <button class="btn btn-sec" type="button" id="b-q">Quitar foto del artículo</button></p>' +
      '<table class="tabla" style="margin-top:12px"><thead><tr><th>Artículo</th><th>Foto</th></tr></thead><tbody>' +
      BLOG_ARTICULOS.map(function (a) {
        return '<tr><td>' + e(a.titulo) + '</td><td>' + (bf[a.ruta] ? '<img src="' + e(bf[a.ruta]) + '" alt="" style="width:70px;border-radius:4px">' : '<span class="peq">Sin foto</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    function avisoOk(msg) { toast(msg); }

    $('#s-hero-g').addEventListener('click', async function () {
      try {
        var cambios = { hero_titulo: $('#s-hero-t').value.trim() || null };
        var f = archivoDe('s-hero-f');
        if (f) cambios.hero_foto = await subirFotoSitio(f, 'portada');
        await guardarSitio(cambios); avisoOk('Portada guardada.'); ruta();
      } catch (x) { fallo(x); }
    });

    $('#s-car-g').addEventListener('click', async function () {
      try {
        var lista = [];
        for (var i = 0; i < 5; i++) {
          var url = $('#c-url-' + i).value;
          if (!url) continue;
          var item = { url: url, titulo: $('#c-tit-' + i).value.trim(), texto: $('#c-txt-' + i).value.trim() };
          var prev = car[i] || {};
          var f = archivoDe('c-foto-' + i);
          item.foto = f ? await subirFotoSitio(f, 'carrusel') : (prev.foto || null);
          lista.push(item);
        }
        await guardarSitio({ carrusel: lista }); avisoOk('Carrusel guardado.'); ruta();
      } catch (x) { fallo(x); }
    });

    $('#s-nos-g').addEventListener('click', async function () {
      try {
        var cambios = { licencia_texto: $('#s-lic').value.trim() || null };
        var f = archivoDe('s-nos-f');
        if (f) cambios.nosotros_foto = await subirFotoSitio(f, 'nosotros');
        await guardarSitio(cambios); avisoOk('Sobre nosotros guardado.'); ruta();
      } catch (x) { fallo(x); }
    });

    $('#b-g').addEventListener('click', async function () {
      try {
        var ruta_art = $('#b-art').value;
        var f = archivoDe('b-foto');
        if (!ruta_art || !f) throw new Error('Elige el artículo y la foto.');
        var url = await subirFotoSitio(f, 'blog');
        var mapa = Object.assign({}, bf); mapa[ruta_art] = url;
        await guardarSitio({ blog_fotos: mapa }); avisoOk('Foto del artículo guardada.'); ruta();
      } catch (x) { fallo(x); }
    });

    $('#b-q').addEventListener('click', async function () {
      try {
        var ruta_art = $('#b-art').value;
        if (!ruta_art) throw new Error('Elige el artículo.');
        var mapa = Object.assign({}, bf); delete mapa[ruta_art];
        await guardarSitio({ blog_fotos: mapa }); avisoOk('Foto quitada.'); ruta();
      } catch (x) { fallo(x); }
    });
  }

  // ---------------------------------------------------------------- WhatsApp
  async function guardarConfig(parcial) {
    var nuevo = Object.assign({}, G.cfg, parcial);
    chk(await sb.from('config').upsert({ clave: 'general', valor: nuevo, updated_at: new Date().toISOString() }));
    G.cfg = nuevo;
  }
  async function vistaWhatsApp() {
    await cargarBase();
    var ejemplo = { referencia: 'CC-0001', titulo: 'Casa de ejemplo', precio: 85000, moneda: 'USD', municipio: 'Playa', zona: 'Miramar' };
    $('#vista').innerHTML = '<h1>Configuración de WhatsApp</h1>' +
      '<div class="panel-bloque"><h2>Representantes</h2><p class="peq">Cada propiedad se asigna a un representante y su botón abre ese WhatsApp. Escribe el número con prefijo de país (+53).</p>' +
      '<table class="tabla"><thead><tr><th>Nombre</th><th>WhatsApp</th><th>Activo</th><th></th></tr></thead><tbody id="t-reps">' +
      G.reps.map(function (r) {
        return '<tr data-id="' + e(r.id) + '"><td><input class="r-n" value="' + e(r.nombre) + '"></td><td><input class="r-w" type="tel" value="' + e(r.whatsapp) + '"></td><td><input class="r-a" type="checkbox"' + (r.activo ? ' checked' : '') + '></td>' +
          '<td><button class="btn btn-sec btn-peq" data-g="1">Guardar</button> <button class="btn btn-peligro btn-peq" data-x="1">Quitar</button></td></tr>';
      }).join('') + '</tbody></table>' +
      '<form class="f-linea" id="f-rep" style="margin-top:14px"><div><label for="n-n">Nuevo representante</label><input id="n-n" required placeholder="Nombre"></div><div><label for="n-w">WhatsApp</label><input id="n-w" type="tel" required placeholder="+53 5xxxxxxx"></div><div><button class="btn" type="submit" style="width:100%">Añadir</button></div></form></div>' +
      '<div class="panel-bloque"><h2>WhatsApp general</h2><p class="peq">Número del botón general del catálogo. Si lo dejas vacío se usa el del primer representante activo.</p>' +
      '<div class="f-linea"><div><label for="w-gen">Número general</label><input id="w-gen" type="tel" value="' + e(G.cfg.whatsapp_general || '') + '" placeholder="+53 5xxxxxxx"></div></div></div>' +
      '<div class="panel-bloque"><h2>Canal de WhatsApp</h2><p class="peq">Enlace de invitación al canal (https://whatsapp.com/channel/…). Si lo dejas vacío, el icono no aparece en el chat.</p>' +
      '<div class="f-linea"><div><label for="w-canal">Enlace del canal</label><input id="w-canal" type="url" value="' + e(G.cfg.whatsapp_canal || '') + '" placeholder="https://whatsapp.com/channel/…"></div></div></div>' +
      '<div class="panel-bloque"><h2>Mensaje preparado</h2><p class="peq">Variables: {referencia} {titulo} {precio} {ubicacion} {enlace}. Déjalo vacío para usar el mensaje estándar.</p>' +
      '<textarea id="w-msg" rows="8" placeholder="' + e(CC.MENSAJE_POR_DEFECTO) + '">' + e(G.cfg.mensaje_whatsapp || '') + '</textarea>' +
      '<p class="mini" style="margin-top:12px">Vista previa</p><pre class="pre" id="w-prev" style="white-space:pre-wrap;background:var(--negro-3);padding:12px;border-radius:8px;margin:0"></pre>' +
      '<p style="margin-top:14px"><button class="btn" id="w-guardar">Guardar configuración de WhatsApp</button></p></div>';
    function prev() { $('#w-prev').textContent = CC.mensajeWhatsApp(ejemplo, $('#w-msg').value, origen() + '/p/CC-0001'); }
    $('#w-msg').addEventListener('input', prev); prev();
    $('#w-guardar').addEventListener('click', async function () {
      try {
        var canal = $('#w-canal').value.trim();
        if (canal && !/^https:\/\/(chat\.)?whatsapp\.com\//.test(canal)) throw new Error('El enlace del canal debe empezar por https://whatsapp.com/ (o https://chat.whatsapp.com/).');
        await guardarConfig({ whatsapp_general: $('#w-gen').value.trim(), whatsapp_canal: canal || null, mensaje_whatsapp: $('#w-msg').value });
        toast('Configuración guardada.');
      } catch (x) { fallo(x); }
    });
    $('#f-rep').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      try {
        if (CC.normalizarWhatsApp($('#n-w').value).length < 8) throw new Error('El número de WhatsApp no parece válido.');
        chk(await sb.from('representantes').insert({ nombre: $('#n-n').value.trim(), whatsapp: $('#n-w').value.trim(), orden: G.reps.length + 1 }));
        toast('Representante añadido.'); ruta();
      } catch (x) { fallo(x); }
    });
    $('#t-reps').addEventListener('click', async function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      var tr = b.closest('tr'), id = tr.getAttribute('data-id');
      try {
        if (b.getAttribute('data-g')) {
          var w = $('.r-w', tr).value.trim();
          if (CC.normalizarWhatsApp(w).length < 8) throw new Error('El número de WhatsApp no parece válido.');
          chk(await sb.from('representantes').update({ nombre: $('.r-n', tr).value.trim(), whatsapp: w, activo: $('.r-a', tr).checked }).eq('id', id));
          toast('Representante guardado.');
        } else if (b.getAttribute('data-x')) {
          if (!window.confirm('¿Quitar este representante? Las propiedades que lo tengan asignado quedarán sin representante y usarán el WhatsApp general.')) return;
          chk(await sb.from('representantes').delete().eq('id', id)); toast('Representante eliminado.'); ruta();
        }
      } catch (x) { fallo(x); }
    });
  }

  // ---------------------------------------------------------------- configuración del catálogo
  async function vistaCatalogo() {
    await cargarBase();
    var c = G.cfg;
    $('#vista').innerHTML = '<h1>Configuración del catálogo</h1><form class="panel-bloque" id="f-cfg">' +
      '<div class="f-linea" style="grid-template-columns:1fr">' +
      '<div><label for="c-nombre">Nombre de la agencia</label><input id="c-nombre" value="' + e(c.agencia_nombre) + '" required></div>' +
      '<div><label for="c-eslogan">Eslogan</label><input id="c-eslogan" value="' + e(c.eslogan) + '"></div>' +
      '<div><label for="c-pres">Presentación de la agencia (se muestra en el inicio)</label><textarea id="c-pres" rows="4">' + e(c.presentacion) + '</textarea></div>' +
      '<div><label for="c-mail">Correo de contacto (opcional)</label><input id="c-mail" type="email" value="' + e(c.email || '') + '"></div></div>' +
      '<button class="btn" type="submit">Guardar</button></form>' +
      '<div class="panel-bloque"><h2>Tu dirección web</h2><p>Las propiedades se comparten con enlaces como:</p><p class="enlace-corto"><strong>' + e(origen()) + '/p/CC-0001</strong></p>' +
      '<p class="peq">Para usar un dominio propio, mira «Dominio propio» en el README. Los enlaces se adaptan solos.</p></div>';
    $('#f-cfg').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      try { await guardarConfig({ agencia_nombre: $('#c-nombre').value.trim(), eslogan: $('#c-eslogan').value.trim(), presentacion: $('#c-pres').value.trim(), email: $('#c-mail').value.trim() }); toast('Configuración guardada. Las fichas lo muestran en menos de un minuto.'); }
      catch (x) { fallo(x); }
    });
  }

  boot().catch(function (x) { console.error(x); app.innerHTML = '<div class="login"><h1>Error</h1><p>' + e(x.message) + '</p></div>'; });
})();
