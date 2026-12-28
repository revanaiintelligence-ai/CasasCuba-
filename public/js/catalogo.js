/* CasasCuba – catálogo público. Lee de Supabase con la clave pública (solo propiedades publicadas por RLS). */
(function () {
  'use strict';
  var CC = window.CC, ENV = window.CC_ENV || {};
  var $ = function (id) { return document.getElementById(id); };
  var e = CC.escapeHtml;
  var POR_PAGINA = 12;
  var estado = { pagina: 0, total: 0, recientes: 0 };
  var ubic = [];

  if (!ENV.supabaseUrl || !ENV.anonKey) {
    var av = $('aviso-config');
    av.hidden = false;
    av.innerHTML = '<div class="aviso-config"><strong>Falta configurar la conexión.</strong> Define <code>SUPABASE_URL</code> y <code>SUPABASE_ANON_KEY</code> en Netlify (Site configuration → Environment variables) y vuelve a desplegar. Mira el README, paso 4.</div>';
    $('b-mas').hidden = true;
    return;
  }

  function api(ruta, contar) {
    var h = { apikey: ENV.anonKey, Accept: 'application/json' };
    if (String(ENV.anonKey).indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + ENV.anonKey;
    if (contar) h.Prefer = 'count=exact';
    return fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/' + ruta, { headers: h }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var total = null, cr = r.headers.get('content-range');
      if (cr && cr.indexOf('/') > -1) { var t = cr.split('/')[1]; if (t !== '*') total = parseInt(t, 10); }
      return r.json().then(function (d) { return { datos: d, total: total }; });
    });
  }

  function tarjeta(p) {
    var f = p.fotos && p.fotos[0];
    var rc = p.render_comercial_path ? CC.fotoUrl(ENV.supabaseUrl, p.render_comercial_path) : '';
    var rf = p.render_familiar_path ? CC.fotoUrl(ENV.supabaseUrl, p.render_familiar_path) : '';
    var fotoSrc = f ? CC.fotoUrl(ENV.supabaseUrl, f.thumb_path || f.path) : (rc || rf);
    var img = fotoSrc ? '<img src="' + e(fotoSrc) + '" alt="' + e(p.titulo) + '" loading="lazy" decoding="async">'
                : '<div class="tp-sin">' + CC_T('sinFoto') + '</div>';
    var vistas = (rc || rf) ? '<div class="tp-vistas" role="group" aria-label="Ver foto o render">' +
        (f ? '<button type="button" class="tp-vista" aria-pressed="' + (!!f) + '" data-src="' + e(fotoSrc) + '" data-tipo="foto">' + CC_T('verFoto') + '</button>' : '') +
        (rc ? '<button type="button" class="tp-vista" aria-pressed="' + (!f) + '" data-src="' + e(rc) + '" data-tipo="render">' + CC_T('verRenderC') + '</button>' : '') +
        (rf ? '<button type="button" class="tp-vista" aria-pressed="false" data-src="' + e(rf) + '" data-tipo="render">' + CC_T('verRenderF') + '</button>' : '') +
        '</div><p class="tp-leyenda"' + (f ? ' hidden' : '') + '>' + CC_T('rendLey') + '</p>' : '';
    var etq = '<span class="etq etq-oro">' + e(CC.OPERACIONES[p.operacion] || '') + '</span>' +
      (p.estado === 'reservado' ? '<span class="etq">' + CC_T('reservada') + '</span>' : '');
    var datos = [];
    if (p.habitaciones != null) datos.push(p.habitaciones + ' ' + CC_T('habTxt'));
    if (p.banos != null) datos.push(p.banos + ' ' + CC_T('banosTxt'));
    if (p.superficie_construida != null) datos.push(CC.formatoNumero(p.superficie_construida) + ' m²');
    var fav = window.CC_FAV ? window.CC_FAV.botonHtml(p.referencia) : '';
    return '<div class="tarjeta-wrap"><a class="tarjeta-prop" href="/p/' + encodeURIComponent(p.referencia) + '">' +
      '<div class="tp-foto">' + img + '<div class="tp-etq">' + etq + '</div></div>' +
      '<div class="tp-cuerpo">' +
        '<span class="tp-ref">' + e(p.referencia) + ' · ' + e(CC.TIPOS[p.tipo] || '') + '</span>' +
        '<span class="tp-precio">' + e(CC.formatoPrecio(p.precio, p.moneda)) + '</span>' +
        '<h3 class="tp-titulo">' + e(p.titulo) + '</h3>' +
        '<p class="tp-ubic">' + e(CC.ubicacionCorta(p)) + '</p>' +
        '<div class="tp-datos">' + datos.map(function (d) { return '<span>' + e(d) + '</span>'; }).join('') + '</div>' +
      '</div></a>' + vistas + fav + '</div>';
  }

  // ---------- Filtros ----------
  function leerFiltros() {
    var f = {
      busqueda: $('q').value.trim(),
      provincia: $('f-provincia').value, municipio: $('f-municipio').value, zona: $('f-zona').value,
      tipo: $('f-tipo').value, operacion: $('f-operacion').value, moneda: $('f-moneda').value,
      precioMin: $('f-pmin').value, precioMax: $('f-pmax').value,
      habitaciones: $('f-hab').value, banos: $('f-banos').value, orden: $('f-orden').value
    };
    Object.keys(CC.CARACT_BOOL).forEach(function (k) { var c = document.getElementById('c-' + k); if (c && c.checked) f[k] = true; });
    return f;
  }

  var CLAVES = { busqueda: 'q', provincia: 'provincia', municipio: 'municipio', zona: 'zona', tipo: 'tipo', operacion: 'op',
    moneda: 'moneda', precioMin: 'pmin', precioMax: 'pmax', habitaciones: 'hab', banos: 'banos', orden: 'orden' };

  function guardarEnUrl(f) {
    var q = new URLSearchParams();
    Object.keys(CLAVES).forEach(function (k) { if (f[k] && !(k === 'orden' && f[k] === 'recientes')) q.set(CLAVES[k], f[k]); });
    var cs = Object.keys(CC.CARACT_BOOL).filter(function (k) { return f[k]; });
    if (cs.length) q.set('car', cs.join(','));
    var s = q.toString();
    history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
  }

  function cargarDesdeUrl() {
    var q = new URLSearchParams(location.search);
    $('q').value = q.get('q') || '';
    $('f-provincia').value = q.get('provincia') || '';
    poblarMunicipios(); $('f-municipio').value = q.get('municipio') || '';
    poblarZonas(); $('f-zona').value = q.get('zona') || '';
    $('f-tipo').value = q.get('tipo') || '';
    $('f-operacion').value = q.get('op') || '';
    $('f-moneda').value = q.get('moneda') || '';
    $('f-pmin').value = q.get('pmin') || '';
    $('f-pmax').value = q.get('pmax') || '';
    $('f-hab').value = q.get('hab') || '';
    $('f-banos').value = q.get('banos') || '';
    $('f-orden').value = q.get('orden') || 'recientes';
    var cs = (q.get('car') || '').split(',');
    Object.keys(CC.CARACT_BOOL).forEach(function (k) { var c = $('c-' + k); if (c) c.checked = cs.indexOf(k) > -1; });
    var hayFiltros = ['provincia', 'municipio', 'zona', 'tipo', 'op', 'moneda', 'pmin', 'pmax', 'hab', 'banos', 'car'].some(function (k) { return q.get(k); });
    if (hayFiltros) mostrarFiltros(true);
  }

  function opciones(sel, valores, primera) {
    var actual = sel.value;
    sel.innerHTML = '<option value="">' + primera + '</option>' + valores.map(function (v) { return '<option>' + e(v) + '</option>'; }).join('');
    sel.value = valores.indexOf(actual) > -1 ? actual : '';
  }
  function unicos(arr) { return arr.filter(function (v, i) { return v && arr.indexOf(v) === i; }).sort(function (a, b) { return a.localeCompare(b, 'es'); }); }
  function poblarMunicipios() {
    var prov = $('f-provincia').value;
    opciones($('f-municipio'), unicos(ubic.filter(function (u) { return !prov || u.provincia === prov; }).map(function (u) { return u.municipio; })), CC_T('optTodos'));
    poblarZonas();
  }
  function poblarZonas() {
    var prov = $('f-provincia').value, mun = $('f-municipio').value;
    opciones($('f-zona'), unicos(ubic.filter(function (u) { return (!prov || u.provincia === prov) && (!mun || u.municipio === mun); }).map(function (u) { return u.zona; })), CC_T('optTodas'));
  }
  function mostrarFiltros(v) {
    $('filtros').hidden = !v; $('b-filtros').setAttribute('aria-expanded', String(v));
  }

  // ---------- Carga ----------
  function hayFiltros(f) {
    var base = ['busqueda', 'provincia', 'municipio', 'zona', 'tipo', 'operacion', 'moneda', 'precioMin', 'precioMax', 'habitaciones', 'banos']
      .some(function (k) { return !!f[k]; });
    return base || Object.keys(CC.CARACT_BOOL).some(function (k) { return !!f[k]; });
  }

  var cargando = false;
  function pintarChips() {
    var c = $('chips-tipo'); if (!c) return;
    var claves = [''].concat(Object.keys(CC.TIPOS));
    c.innerHTML = claves.map(function (k) {
      return '<button type="button" class="chip" data-tipo="' + k + '" aria-pressed="false">' + e(k ? CC.TIPOS[k] : CC_T('optTodas')) + '</button>';
    }).join('');
    c.addEventListener('click', function (ev) {
      var b = ev.target.closest('.chip'); if (!b) return;
      $('f-tipo').value = b.getAttribute('data-tipo'); buscar(true);
    });
  }
  function marcarChips() {
    var v = $('f-tipo').value;
    document.querySelectorAll('#chips-tipo .chip').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-tipo') === v)); });
  }

  function buscar(reiniciar) {
    if (cargando) return;
    cargando = true;
    if (reiniciar) { estado.pagina = 0; $('rejilla').innerHTML = ''; }
    $('resumen').textContent = CC_T('cargando');
    var f = leerFiltros();
    marcarChips();
    guardarEnUrl(f);
    $('hint-orden').hidden = !((f.orden === 'precio_asc' || f.orden === 'precio_desc') && !f.moneda);
    var qs = CC.consultaCatalogo(f, { porPagina: POR_PAGINA, pagina: estado.pagina });
    return api('propiedades?' + qs, true).then(function (r) {
      $('rejilla').insertAdjacentHTML('beforeend', r.datos.map(tarjeta).join(''));
      estado.total = r.total != null ? r.total : (estado.pagina * POR_PAGINA + r.datos.length);
      var mostradas = $('rejilla').children.length;
      $('vacio').hidden = mostradas > 0;
      $('resumen').textContent = mostradas ? CC_T('mostrando', { n: mostradas, t: estado.total }) : '';
      $('b-mas').hidden = mostradas >= estado.total;
    }).catch(function () {
      $('resumen').textContent = CC_T('errorCat');
    }).then(function () { cargando = false; });
  }

  function cargarConfig() {
    return Promise.all([
      api('config?clave=eq.general&select=valor'),
      api('representantes?activo=eq.true&select=nombre,whatsapp&order=orden.asc&limit=1')
    ]).then(function (res) {
      var cfg = Object.assign({}, CC.CONFIG_POR_DEFECTO, (res[0].datos[0] && res[0].datos[0].valor) || {});
      $('eslogan').textContent = cfg.eslogan; $('presentacion').textContent = cfg.presentacion;
      $('pie-nombre').textContent = cfg.agencia_nombre; $('pie-eslogan').textContent = cfg.eslogan;
      var num = cfg.whatsapp_general || (res[1].datos[0] && res[1].datos[0].whatsapp) || '';
      if (num) {
        var msg = 'Hola, quiero información sobre las propiedades de ' + cfg.agencia_nombre + '.';
        var url = CC.waLink(num, msg);
        ['wa-general', 'wa-flot'].forEach(function (id) { $(id).href = url; $(id).hidden = false; });
      }
      if (cfg.email) { var m = $('contacto-mail'); m.hidden = false; m.innerHTML = 'Correo: <a href="mailto:' + e(cfg.email) + '">' + e(cfg.email) + '</a>'; }
    }).catch(function () {});
  }

  function cargarUbicaciones() {
    return api('ubicaciones_publicas?select=provincia,municipio,zona&limit=1000').then(function (r) {
      ubic = r.datos;
      opciones($('f-provincia'), unicos(ubic.map(function (u) { return u.provincia; })), CC_T('optTodas'));
    }).catch(function () {});
  }

  function init() {
    opciones($('f-tipo'), [], CC_T('optTodos'));
    $('f-tipo').innerHTML = '<option value="">' + CC_T('optTodos') + '</option>' + Object.keys(CC.TIPOS).map(function (k) { return '<option value="' + k + '">' + e(CC.TIPOS[k]) + '</option>'; }).join('');
    $('f-moneda').innerHTML = '<option value="">' + CC_T('optCualquiera') + '</option>' + CC.MONEDAS.map(function (m) { return '<option>' + m + '</option>'; }).join('');
    $('f-carac').innerHTML = Object.keys(CC.CARACT_BOOL).map(function (k) {
      return '<label class="chk"><input type="checkbox" id="c-' + k + '"> ' + e(CC.CARACT_BOOL[k]) + '</label>';
    }).join('');

    $('b-filtros').addEventListener('click', function () { mostrarFiltros($('filtros').hidden); });
    $('f-provincia').addEventListener('change', poblarMunicipios);
    $('f-municipio').addEventListener('change', poblarZonas);
    $('filtros').addEventListener('submit', function (ev) { ev.preventDefault(); buscar(true); });
    $('rejilla').addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('.tp-vista');
      if (!b) return;
      ev.preventDefault();
      var wrap = b.closest('.tarjeta-wrap'), img = wrap && wrap.querySelector('.tp-foto img');
      if (img && b.getAttribute('data-src')) img.src = b.getAttribute('data-src');
      wrap.querySelectorAll('.tp-vista').forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
      var ley = wrap.querySelector('.tp-leyenda'); if (ley) ley.hidden = b.getAttribute('data-tipo') !== 'render';
    });
    $('f-buscar').addEventListener('submit', function (ev) { ev.preventDefault(); buscar(true); document.getElementById('catalogo').scrollIntoView(); });
    $('f-orden').addEventListener('change', function () { buscar(true); });
    $('f-tipo').addEventListener('change', function () { marcarChips(); buscar(true); });
    pintarChips();
    $('b-limpiar').addEventListener('click', function () {
      ['f-provincia', 'f-tipo', 'f-operacion', 'f-moneda', 'f-pmin', 'f-pmax', 'f-hab', 'f-banos', 'q'].forEach(function (id) { $(id).value = ''; });
      Object.keys(CC.CARACT_BOOL).forEach(function (k) { $('c-' + k).checked = false; });
      poblarMunicipios(); buscar(true);
    });
    $('b-mas').addEventListener('click', function () { estado.pagina++; buscar(false); });

    cargarUbicaciones().then(function () { cargarDesdeUrl(); return buscar(true); });
    cargarConfig();
  }
  // Al cambiar de idioma se actualizan las opciones "todas/todos/cualquiera", el chip de todos y las tarjetas.
  document.addEventListener('cc-idioma', function () {
    [['f-provincia', 'optTodas'], ['f-zona', 'optTodas'], ['f-municipio', 'optTodos'], ['f-tipo', 'optTodos'],
     ['f-moneda', 'optCualquiera'], ['f-hab', 'optCualquiera'], ['f-banos', 'optCualquiera']].forEach(function (par) {
      var o = $(par[0]) && $(par[0]).querySelector('option[value=""]');
      if (o) o.textContent = CC_T(par[1]);
    });
    var todos = document.querySelector('#chips-tipo .chip[data-tipo=""]');
    if (todos) todos.textContent = CC_T('optTodas');
    buscar(true);
  });
  init();
})();
