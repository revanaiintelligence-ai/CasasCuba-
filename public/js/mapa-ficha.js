// Mapa de la ficha: círculo aproximado (300 m) y lugares cercanos (OpenStreetMap vía Overpass).
// Solo usa el punto aproximado que llega en la página; la ubicación exacta nunca se publica.
(function () {
  var el = document.getElementById('mapa-ficha');
  if (!el) return;
  var lat = parseFloat(el.getAttribute('data-lat')), lng = parseFloat(el.getAttribute('data-lng'));
  var out = document.getElementById('cercanos');
  var RADIO_ZONA = 300, RADIO_BUSCA = 800;
  if (!isFinite(lat) || !isFinite(lng)) return;

  var CATEGORIAS = [
    { id: 'escuelas', nombre: 'Escuelas', amenity: ['school', 'kindergarten', 'university', 'college'] },
    { id: 'salud', nombre: 'Salud', amenity: ['hospital', 'clinic', 'doctors', 'pharmacy'] },
    { id: 'restaurantes', nombre: 'Restaurantes y cafés', amenity: ['restaurant', 'cafe', 'fast_food'] },
    { id: 'bancos', nombre: 'Bancos y cajeros', amenity: ['bank', 'atm'] },
    { id: 'compras', nombre: 'Compras', shop: ['supermarket', 'convenience', 'bakery'] },
    { id: 'transporte', nombre: 'Transporte y combustible', amenity: ['bus_station', 'fuel'] },
    { id: 'paradas', nombre: 'Paradas de guagua', highway: ['bus_stop'] },
    { id: 'parques', nombre: 'Parques', leisure: ['park'] }
  ];

  function etiquetaCategoria(t) {
    for (var i = 0; i < CATEGORIAS.length; i++) {
      var c = CATEGORIAS[i];
      if (c.amenity && t.amenity && c.amenity.indexOf(t.amenity) >= 0) return c;
      if (c.shop && t.shop && c.shop.indexOf(t.shop) >= 0) return c;
      if (c.highway && t.highway && c.highway.indexOf(t.highway) >= 0) return c;
      if (c.leisure && t.leisure && c.leisure.indexOf(t.leisure) >= 0) return c;
    }
    return null;
  }

  function metros(la1, lo1, la2, lo2) {
    var dLa = (la1 - la2) * 111320, dLo = (lo1 - lo2) * 111320 * Math.cos(la1 * Math.PI / 180);
    return Math.sqrt(dLa * dLa + dLo * dLo);
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function cargarLeaflet() {
    return new Promise(function (ok, bad) {
      if (window.L) return ok(window.L);
      var css = document.createElement('link');
      css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(css);
      var js = document.createElement('script');
      js.src = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
      js.onload = function () { ok(window.L); };
      js.onerror = function () { bad(new Error('mapa')); };
      document.head.appendChild(js);
    });
  }

  function dibujarMapa(L) {
    var mapa = L.map(el, { scrollWheelZoom: false }).setView([lat, lng], 15);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
    L.circle([lat, lng], { radius: RADIO_ZONA, color: '#c9a646', weight: 2, fillOpacity: 0.18 }).addTo(mapa);
  }

  function consultarCercanos() {
    var filtros = '';
    CATEGORIAS.forEach(function (c) {
      ['amenity', 'shop', 'highway', 'leisure'].forEach(function (clave) {
        if (c[clave]) {
          filtros += 'nwr["' + clave + '"~"^(' + c[clave].join('|') + ')$"](around:' + RADIO_BUSCA + ',' + lat + ',' + lng + ');';
        }
      });
    });
    var consulta = '[out:json][timeout:25];(' + filtros + ');out center 300;';
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var corte = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : null;
    return fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(consulta),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      if (!r.ok) throw new Error('overpass');
      return r.json();
    }).finally(function () { if (corte) clearTimeout(corte); });
  }

  function pintarCercanos(datos) {
    var grupos = {};
    (datos.elements || []).forEach(function (x) {
      var t = x.tags || {};
      var c = etiquetaCategoria(t);
      if (!c) return;
      var la = x.lat != null ? x.lat : (x.center && x.center.lat), lo = x.lon != null ? x.lon : (x.center && x.center.lon);
      if (la == null || lo == null) return;
      var d = Math.round(metros(lat, lng, la, lo));
      if (!grupos[c.id]) grupos[c.id] = { nombre: c.nombre, n: 0, min: null, nombreMin: '' };
      var g = grupos[c.id];
      g.n++;
      if (g.min === null || d < g.min) { g.min = d; g.nombreMin = t.name || ''; }
    });
    var ids = Object.keys(grupos);
    if (!ids.length) { out.textContent = 'No encontramos lugares cercanos registrados en el mapa abierto.'; return; }
    out.innerHTML = '<ul class="lista-cercanos">' + CATEGORIAS.filter(function (c) { return grupos[c.id]; }).map(function (c) {
      var g = grupos[c.id];
      return '<li><strong>' + esc(g.nombre) + '</strong>: ' + g.n + ' en unos ' + RADIO_BUSCA + ' m' +
        ' · la más cercana a ' + g.min + ' m' + (g.nombreMin ? ' (' + esc(g.nombreMin) + ')' : '') + '</li>';
    }).join('') + '</ul><p class="peq">Datos de OpenStreetMap; pueden estar incompletos.</p>';
  }

  cargarLeaflet().then(dibujarMapa).catch(function () {
    el.textContent = 'No se pudo cargar el mapa. Revisa la conexión.';
  });
  consultarCercanos().then(pintarCercanos).catch(function () {
    out.textContent = 'No se pudieron cargar los lugares cercanos ahora. Inténtalo más tarde.';
  });
})();
