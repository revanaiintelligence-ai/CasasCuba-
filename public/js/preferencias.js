// Preferencias del visitante: tema, idioma, favoritos y alertas de precio.
// Todo lo que se guarda aquí es del propio navegador (no se comparte entre personas).
// Se carga sin "defer" para que window.CC_FAV exista antes de pintar el catálogo.
(function () {
  var ENV = window.CC_ENV || {};
  var CLAVE_FAV = 'cc-favoritos', CLAVE_TEMA = 'cc-tema', CLAVE_IDIOMA = 'cc-idioma';
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.9c0 5.6-7.5 10-7.5 10z"/></svg>';

  function leer(clave, def) { try { var v = JSON.parse(localStorage.getItem(clave)); return v == null ? def : v; } catch (e) { return def; } }
  function guardar(clave, v) { try { localStorage.setItem(clave, JSON.stringify(v)); } catch (e) {} }

  // ---------- Favoritos ----------
  var FAV = {
    lista: function () { var v = leer(CLAVE_FAV, []); return Array.isArray(v) ? v : []; },
    es: function (ref) { return FAV.lista().indexOf(ref) > -1; },
    alternar: function (ref) {
      var l = FAV.lista(), i = l.indexOf(ref);
      if (i > -1) l.splice(i, 1); else l.unshift(ref);
      guardar(CLAVE_FAV, l.slice(0, 200));
      return i === -1;
    },
    botonHtml: function (ref) {
      var on = FAV.es(ref);
      return '<button class="fav" type="button" data-ref="' + ref.replace(/"/g, '') + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Quitar de favoritos' : 'Guardar en favoritos') + '">' + HEART + '</button>';
    }
  };
  window.CC_FAV = FAV;

  // ---------- Tema ----------
  function aplicarTema(t) {
    document.documentElement.setAttribute('data-tema', t);
    document.querySelectorAll('[data-set-tema]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-set-tema') === t)); });
  }
  function tema() { return leer(CLAVE_TEMA, 'claro') === 'oscuro' ? 'oscuro' : 'claro'; }

  // ---------- Idioma (solo textos de la interfaz; el contenido sigue en español) ----------
  var IDIOMA = {
    es: { nuevos: 'Gestión Inmobiliaria en Cuba', h1Inicio: 'CasasCuba Real Estate Propiedades Verificadas', comprarPill: 'Quiero comprar propiedad', venderPill: 'Quiero vender propiedad', destacados: 'Destacados', verTodo: 'Ver todo', prontoDest: 'Pronto verá propiedades destacadas aquí.', buscar: 'Buscar por zona o precio', favIntro: 'Propiedades que guardó. Cuando quiera avanzar, escriba al asesor de cada una.', favVacio: 'Todavía no ha guardado propiedades. Pulse el corazón en cualquier propiedad del catálogo.', vaciar: 'Vaciar lista', filtros: 'Filtros', ordenar: 'Ordenar', todas: 'Todas las propiedades', administrador: 'Administrador', accesos: 'Accesos', inicio: 'Inicio', catalogo: 'Catálogo', favoritos: 'Favoritos', blog: 'Blog', mas: 'Más', ajustes: 'Ajustes',
          tema: 'Tema', claro: 'Claro', oscuro: 'Oscuro', idioma: 'Idioma', alertas: 'Alertas de precio',
          alertasTxt: 'Le avisamos cuando haya propiedades nuevas dentro de su rango de precio.',
          vender: 'Vender mi propiedad', comprar: 'Buscar propiedad', verificacion: 'Verificación', criterio: 'Criterio inmobiliario',
          nosotros: 'Nosotros', contacto: 'Contacto', cerrar: 'Cerrar', guardados: 'Lo que guardaste',
          sinFav: 'Todavía no ha guardado propiedades. Pulse el corazón en cualquier propiedad del catálogo.',
          verCatalogo: 'Ver catálogo', quieroComprar: 'Quiero comprar', quieroVender: 'Quiero vender',
          buscar: 'Buscar por zona o precio', minimo: 'Precio mínimo', maximo: 'Precio máximo', moneda: 'Moneda',
          zona: 'Zona de interés (opcional)', nombre: 'Nombre (opcional)', contactoLbl: 'WhatsApp o teléfono',
          activar: 'Activar alerta', guardado: 'Listo. Guardamos su alerta y le contactaremos.', error: 'No pudimos guardar la alerta. Inténtelo de nuevo.',
          preguntaPill1: '¿Qué casas hay en Miramar?', preguntaPill2: 'Apartamentos hasta 100 000 USD', preguntaPill3: '¿Cómo funciona la verificación?',
          catHero: 'Encuentre su próxima propiedad', catBusca: 'Busca por zona, municipio, referencia o título', buscarBtn: 'Buscar',
          ordRec: 'Más recientes', ordAsc: 'Precio ascendente', ordDesc: 'Precio descendente',
          hintOrden: 'Para ordenar por precio elija antes una moneda en los filtros (no se convierten monedas).',
          provincia: 'Provincia', municipio: 'Municipio', zonaReparto: 'Zona o reparto', tipoInmueble: 'Tipo de inmueble', operacion: 'Operación',
          monedaCat: 'Moneda', pmin: 'Precio mínimo', pmax: 'Precio máximo', sinLimite: 'Sin límite', habMin: 'Habitaciones (mín.)', banosMin: 'Baños (mín.)',
          optTodas: 'Todas', optTodos: 'Todos', optCualquiera: 'Cualquiera', optVentaAlq: 'Venta y alquiler', optVenta: 'Venta', optAlquiler: 'Alquiler',
          rangoPrecio: 'El rango de precio se aplica solo a la moneda elegida. Los precios no se convierten.', aplicarFiltros: 'Aplicar filtros', limpiar: 'Limpiar',
          sinCoincidencias: 'No hay propiedades que coincidan.', pruebeMenos: 'Pruebe con menos filtros o escríbanos por WhatsApp y le ayudamos a encontrar lo que busca.',
          verMas: 'Ver más propiedades', proximamente: 'Añadiremos más propiedades próximamente…', buscaAlgo: '¿Busca algo específico?',
          escribanosAyuda: 'Escríbanos y le ayudamos a encontrar la propiedad adecuada.', hablarWa: 'Hablar por WhatsApp',
          sinFoto: 'Sin fotografía', reservada: 'Reservada', habTxt: 'hab.', banosTxt: 'baños', cargando: 'Cargando…',
          mostrando: 'Mostrando {n} de {t} propiedades', errorCat: 'No se pudo cargar el catálogo. Revise su conexión e inténtelo de nuevo.' },
    en: { nuevos: 'Real estate management in Cuba', h1Inicio: 'CasasCuba Real Estate Verified Properties', comprarPill: 'I want to buy a property', venderPill: 'I want to sell a property', destacados: 'Featured', verTodo: 'See all', prontoDest: 'Featured properties will appear here soon.', buscar: 'Search by area or price', favIntro: 'Properties you saved. When you are ready, contact each property\'s advisor.', favVacio: 'You have not saved any properties yet. Tap the heart on any property in the catalog.', vaciar: 'Clear list', filtros: 'Filters', ordenar: 'Sort by', todas: 'All properties', administrador: 'Administrator', accesos: 'Shortcuts', inicio: 'Home', catalogo: 'Catalog', favoritos: 'Favorites', blog: 'Blog', mas: 'More', ajustes: 'Settings',
          tema: 'Theme', claro: 'Light', oscuro: 'Dark', idioma: 'Language', alertas: 'Price alerts',
          alertasTxt: 'We will let you know when new properties are listed within your price range.',
          vender: 'Sell my property', comprar: 'Find a property', verificacion: 'Verification', criterio: 'Real estate approach',
          nosotros: 'About', contacto: 'Contact', cerrar: 'Close', guardados: 'What you saved',
          sinFav: 'You have not saved any properties yet. Tap the heart on any property in the catalog.',
          verCatalogo: 'View catalog', quieroComprar: 'I want to buy', quieroVender: 'I want to sell',
          buscar: 'Search by area or price', minimo: 'Minimum price', maximo: 'Maximum price', moneda: 'Currency',
          zona: 'Area of interest (optional)', nombre: 'Name (optional)', contactoLbl: 'WhatsApp or phone',
          activar: 'Activate alert', guardado: 'Done. We saved your alert and will contact you.', error: 'We could not save the alert. Please try again.',
          preguntaPill1: 'What houses are there in Miramar?', preguntaPill2: 'Apartments up to 100,000 USD', preguntaPill3: 'How does property verification work?',
          catHero: 'Find your next property', catBusca: 'Search by area, municipality, reference or title', buscarBtn: 'Search',
          ordRec: 'Most recent', ordAsc: 'Price: low to high', ordDesc: 'Price: high to low',
          hintOrden: 'To sort by price, first choose a currency in the filters (currencies are not converted).',
          provincia: 'Province', municipio: 'Municipality', zonaReparto: 'Area or neighborhood', tipoInmueble: 'Property type', operacion: 'Transaction',
          monedaCat: 'Currency', pmin: 'Minimum price', pmax: 'Maximum price', sinLimite: 'No limit', habMin: 'Bedrooms (min.)', banosMin: 'Bathrooms (min.)',
          optTodas: 'All', optTodos: 'All', optCualquiera: 'Any', optVentaAlq: 'Sale and rent', optVenta: 'Sale', optAlquiler: 'Rent',
          rangoPrecio: 'The price range applies only to the chosen currency. Prices are not converted.', aplicarFiltros: 'Apply filters', limpiar: 'Clear',
          sinCoincidencias: 'No properties match your search.', pruebeMenos: 'Try fewer filters or message us on WhatsApp and we will help you find what you need.',
          verMas: 'See more properties', proximamente: 'More properties will be added soon…', buscaAlgo: 'Looking for something specific?',
          escribanosAyuda: 'Write to us and we will help you find the right property.', hablarWa: 'Chat on WhatsApp',
          sinFoto: 'No photo', reservada: 'Reserved', habTxt: 'bed.', banosTxt: 'baths', cargando: 'Loading…',
          mostrando: 'Showing {n} of {t} properties', errorCat: 'The catalog could not be loaded. Check your connection and try again.' }
  };
  function idioma() { return leer(CLAVE_IDIOMA, 'es') === 'en' ? 'en' : 'es'; }
  // Texto traducido para los scripts de cada página (catálogo, fichas). Reemplaza {n}, {t}… si se pasan.
  window.CC_T = function (k, v) {
    var s = (IDIOMA[idioma()][k] != null ? IDIOMA[idioma()][k] : (IDIOMA.es[k] != null ? IDIOMA.es[k] : k));
    if (v) Object.keys(v).forEach(function (x) { s = s.split('{' + x + '}').join(v[x]); });
    return s;
  };
  window.CC_IDIOMA = idioma;
  function aplicarIdioma(l) {
    var t = IDIOMA[l];
    document.documentElement.lang = l;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n'); if (t[k] != null) el.textContent = t[k];
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var k = el.getAttribute('data-i18n-ph'); if (t[k] != null) el.setAttribute('placeholder', t[k]);
    });
    document.querySelectorAll('[data-set-idioma]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-set-idioma') === l)); });
    document.dispatchEvent(new CustomEvent('cc-idioma', { detail: l }));
  }

  // ---------- Paneles ----------
  function abrir(id, btn) {
    var p = document.getElementById(id), f = document.getElementById('panel-fondo');
    if (!p) return;
    document.querySelectorAll('.panel').forEach(function (x) { x.hidden = x !== p; });
    p.hidden = false; if (f) f.hidden = false;
    document.querySelectorAll('[data-abre]').forEach(function (b) { b.setAttribute('aria-expanded', String(b === btn)); });
    var primero = p.querySelector('button, a, input'); if (primero) primero.focus();
  }
  function cerrarTodo() {
    document.querySelectorAll('.panel').forEach(function (x) { x.hidden = true; });
    var f = document.getElementById('panel-fondo'); if (f) f.hidden = true;
    document.querySelectorAll('[data-abre]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }

  // ---------- Alertas de precio ----------
  function alertaSubmit(form) {
    var fd = new FormData(form), msg = form.querySelector('.form-aviso');
    var contacto = String(fd.get('contacto') || '').trim();
    if (contacto.length < 5) { msg.textContent = 'Escriba un número válido (mínimo 5 caracteres).'; return; }
    var datos = { precio_min: fd.get('precio_min') || null, precio_max: fd.get('precio_max') || null,
                  moneda: fd.get('moneda') || 'USD', zona: String(fd.get('zona') || '').trim().slice(0, 120) || null };
    var t = IDIOMA[idioma()];
    if (!ENV.supabaseUrl || !ENV.anonKey) { msg.textContent = t.error; return; }
    msg.textContent = '…';
    fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/solicitudes', {
      method: 'POST',
      headers: { apikey: ENV.anonKey, Authorization: 'Bearer ' + ENV.anonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ tipo: 'alerta', nombre: String(fd.get('nombre') || '').trim().slice(0, 120) || null, contacto: contacto, canal: fd.get('canal') || 'whatsapp', datos: datos })
    }).then(function (r) { if (!r.ok) throw new Error(); form.reset(); msg.textContent = t.guardado + (datos.precio_min || datos.precio_max ? ' Rango: ' + (datos.precio_min || '0') + ' – ' + (datos.precio_max || 'sin límite') + ' ' + datos.moneda + '.' : ''); })
      .catch(function () { msg.textContent = t.error; });
  }

  // ---------- Favoritos en la portada ----------
  function pintarFavoritos() {
    var cont = document.getElementById('lista-favoritos');
    if (!cont) return;
    var refs = FAV.lista(), t = IDIOMA[idioma()];
    var cuenta = document.getElementById('cuenta-fav'), vaciar = document.getElementById('vaciar-fav');
    if (cuenta) cuenta.textContent = refs.length ? (refs.length === 1 ? 'Tiene 1 propiedad guardada.' : 'Tiene ' + refs.length + ' propiedades guardadas.') : '';
    if (vaciar) vaciar.hidden = !refs.length;
    if (!refs.length) { cont.innerHTML = '<p class="vacio">' + t.sinFav + '</p>'; return; }
    if (!ENV.supabaseUrl || !ENV.anonKey || !window.CC) { cont.innerHTML = ''; return; }
    var q = 'propiedades?select=referencia,titulo,tipo,precio,moneda,habitaciones,banos,zona,municipio,fotos(path,thumb_path,orden)&referencia=in.(' + refs.map(encodeURIComponent).join(',') + ')';
    fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/' + q, { headers: { apikey: ENV.anonKey, Authorization: 'Bearer ' + ENV.anonKey } })
      .then(function (r) { return r.json(); })
      .then(function (datos) {
        if (!Array.isArray(datos) || !datos.length) { cont.innerHTML = '<p class="vacio">' + t.sinFav + '</p>'; return; }
        cont.innerHTML = '<div class="grid-fav">' + datos.map(function (p) {
          var f = p.fotos && p.fotos.sort ? p.fotos.slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); })[0] : null;
          var img = f ? '<img src="' + window.CC.fotoUrl(ENV.supabaseUrl, f.thumb_path || f.path) + '" alt="' + window.CC.escapeHtml(p.titulo) + '" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px">' : '';
          return '<div class="tarjeta-wrap"><a class="tarjeta-prop" href="/p/' + encodeURIComponent(p.referencia) + '">' + img +
            '<div class="tp-cuerpo"><span class="tp-precio">' + window.CC.escapeHtml(window.CC.formatoPrecio(p.precio, p.moneda)) + '</span>' +
            '<h3 class="tp-titulo">' + window.CC.escapeHtml(p.titulo) + '</h3><p class="tp-ubic">' + window.CC.escapeHtml(window.CC.ubicacionCorta(p)) + '</p></div></a>' +
            FAV.botonHtml(p.referencia) + '</div>';
        }).join('') + '</div>';
      }).catch(function () { cont.innerHTML = ''; });
  }

  document.addEventListener('DOMContentLoaded', function () {
    aplicarTema(tema());
    aplicarIdioma(idioma());
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.closest && t.closest('#vaciar-fav')) { guardar(CLAVE_FAV, []); pintarFavoritos(); return; }
      var fav = t.closest && t.closest('.fav');
      if (fav) {
        ev.preventDefault(); ev.stopPropagation();
        var on = FAV.alternar(fav.getAttribute('data-ref'));
        fav.setAttribute('aria-pressed', String(on));
        fav.setAttribute('aria-label', on ? 'Quitar de favoritos' : 'Guardar en favoritos');
        pintarFavoritos();
        return;
      }
      var st = t.closest && t.closest('[data-set-tema]');
      if (st) { var v = st.getAttribute('data-set-tema'); guardar(CLAVE_TEMA, v); aplicarTema(v); return; }
      var si = t.closest && t.closest('[data-set-idioma]');
      if (si) { var l = si.getAttribute('data-set-idioma'); guardar(CLAVE_IDIOMA, l); aplicarIdioma(l); return; }
      var ab = t.closest && t.closest('[data-abre]');
      if (ab) { ev.preventDefault(); abrir(ab.getAttribute('data-abre'), ab); return; }
      if (t.closest && t.closest('[data-cerrar]')) { cerrarTodo(); return; }
      if (t.id === 'panel-fondo') cerrarTodo();
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrarTodo(); });
    var af = document.getElementById('form-alerta');
    if (af) af.addEventListener('submit', function (ev) { ev.preventDefault(); alertaSubmit(af); });
    var mon = document.getElementById('alerta-moneda');
    if (mon && window.CC) mon.innerHTML = window.CC.MONEDAS.map(function (m) { return '<option>' + m + '</option>'; }).join('');
    var tr = document.getElementById('traducir');
    if (tr) tr.href = 'https://translate.google.com/translate?sl=es&tl=en&u=' + encodeURIComponent(location.href);
    pintarFavoritos();
  });
})();
