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

  var base = E.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/';
  var h = { apikey: E.anonKey, Accept: 'application/json' };
  if (String(E.anonKey).indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + E.anonKey;
  var q = 'select=referencia,titulo,municipio,zona,precio,moneda,lat_aprox,lng_aprox' +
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

  function dibujar(L, datos) {
    var mapa = L.map(el, { scrollWheelZoom: false }).setView([21.5, -79.5], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(mapa);
    var puntos = [];
    datos.forEach(function (p) {
      var la = Number(p.lat_aprox), lo = Number(p.lng_aprox);
      if (!isFinite(la) || !isFinite(lo)) return;
      L.circle([la, lo], { radius: RADIO, color: '#1e63c7', weight: 2, fillColor: '#1e63c7', fillOpacity: 0.35 }).addTo(mapa).bindPopup(ficha(p));
      puntos.push([la, lo]);
    });
    if (!puntos.length) { vacio.hidden = false; return; }
    if (puntos.length === 1) mapa.setView(puntos[0], 15);
    else mapa.fitBounds(puntos, { padding: [30, 30] });
  }

  fetch(base + 'propiedades?' + q, { headers: h })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (datos) {
      if (!Array.isArray(datos)) throw new Error('datos');
      return cargarLeaflet().then(function (L) { dibujar(L, datos); });
    })
    .catch(function () { vacio.hidden = false; vacio.textContent = 'No se pudo cargar el mapa ahora. Inténtalo más tarde.'; });
})();
