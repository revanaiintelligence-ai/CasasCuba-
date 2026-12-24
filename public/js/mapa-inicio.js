// Mapa de la portada: un círculo aproximado (300 m) por cada propiedad publicada con punto en el mapa.
// Solo usa lat_aprox/lng_aprox; la ubicación exacta nunca se publica.
(function () {
  'use strict';
  var E = window.CC_ENV || {};
  var el = document.getElementById('mapa-todas');
  var vacio = document.getElementById('mapa-vacio');
  if (!el || !E.supabaseUrl || !E.anonKey) return;
  var CC = window.CC;
  var RADIO = 300;
  var ZOOM_FOTO = 14; // a partir de este zoom se ve la foto en lugar del círculo

  var base = E.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/';
  var h = { apikey: E.anonKey, Accept: 'application/json' };
  if (String(E.anonKey).indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + E.anonKey;
  var q = 'select=referencia,titulo,municipio,zona,precio,moneda,lat_aprox,lng_aprox,fotos(path,thumb_path,principal,orden)' +
    '&estado=in.(publicado,reservado)&lat_aprox=not.is.null&lng_aprox=not.is.null&limit=200';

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

  function ficha(p) {
    var box = document.createElement('div');
    var t = document.createElement('strong'); t.textContent = p.titulo || p.referencia; box.appendChild(t);
    box.appendChild(document.createElement('br'));
    var zona = [p.zona, p.municipio].filter(Boolean).join(', ');
    var txt = document.createTextNode([CC && CC.formatoPrecio ? CC.formatoPrecio(p.precio, p.moneda) : (p.precio + ' ' + p.moneda), zona].filter(Boolean).join(' · '));
    box.appendChild(txt);
    box.appendChild(document.createElement('br'));
    var a = document.createElement('a'); a.href = '/p/' + encodeURIComponent(p.referencia); a.textContent = 'Ver ficha';
    box.appendChild(a);
    return box;
  }

  // Foto principal de la propiedad (la marcada como principal, o la primera por orden).
  function fotoPrincipal(p) {
    var f = (p.fotos || []).slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); });
    var principal = f.filter(function (x) { return x.principal; })[0] || f[0];
    return principal && CC && CC.fotoUrl ? CC.fotoUrl(E.supabaseUrl, principal.thumb_path || principal.path) : null;
  }

  function dibujar(L, datos) {
    var mapa = L.map(el, { scrollWheelZoom: false }).setView([21.5, -79.5], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
    var puntos = [];
    var marcas = [];
    datos.forEach(function (p) {
      var la = Number(p.lat_aprox), lo = Number(p.lng_aprox);
      if (!isFinite(la) || !isFinite(lo)) return;
      var circulo = L.circle([la, lo], { radius: RADIO, color: '#1e63c7', weight: 2, fillColor: '#1e63c7', fillOpacity: 0.35 }).bindPopup(ficha(p));
      var url = fotoPrincipal(p);
      var foto = url ? L.marker([la, lo], {
        icon: L.divIcon({ className: 'mapa-foto', html: '<img src="' + url.replace(/"/g, '&quot;') + '" alt="">', iconSize: [96, 72], iconAnchor: [48, 36] })
      }).bindPopup(ficha(p)) : null;
      circulo.addTo(mapa);
      marcas.push({ circulo: circulo, foto: foto });
      puntos.push([la, lo]);
    });
    // Aviso sobre el mapa mientras está alejado.
    var aviso = L.control({ position: 'bottomleft' });
    aviso.onAdd = function () {
      var d = L.DomUtil.create('div', 'mapa-aviso');
      d.textContent = 'Amplíe para ver la foto de la ubicación';
      return d;
    };
    aviso.addTo(mapa);
    var avisoEl = null;
    // Alejado: círculos. Acercado: foto de cada propiedad.
    function ajustarZoom() {
      var cerca = mapa.getZoom() >= ZOOM_FOTO;
      if (!avisoEl) avisoEl = document.querySelector('#mapa-todas .mapa-aviso');
      if (avisoEl) avisoEl.hidden = cerca;
      marcas.forEach(function (m) {
        if (cerca && m.foto) { if (mapa.hasLayer(m.circulo)) mapa.removeLayer(m.circulo); if (!mapa.hasLayer(m.foto)) m.foto.addTo(mapa); }
        else { if (m.foto && mapa.hasLayer(m.foto)) mapa.removeLayer(m.foto); if (!mapa.hasLayer(m.circulo)) m.circulo.addTo(mapa); }
      });
    }
    mapa.on('zoomend', ajustarZoom);
    if (!puntos.length) { vacio.hidden = false; return; }
    if (puntos.length === 1) mapa.setView(puntos[0], 15);
    else mapa.fitBounds(puntos, { padding: [30, 30] });
    ajustarZoom();
  }

  fetch(base + 'propiedades?' + q, { headers: h })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (datos) {
      if (!Array.isArray(datos)) throw new Error('datos');
      return cargarLeaflet().then(function (L) { dibujar(L, datos); });
    })
    .catch(function () { vacio.hidden = false; vacio.textContent = 'No se pudo cargar el mapa ahora. Inténtelo más tarde.'; });
})();
