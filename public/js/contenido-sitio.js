// Aplica el contenido que se edita desde el panel (config "sitio"): portada, carrusel, Sobre nosotros y fotos de artículos.
// Si no hay contenido guardado, la página se queda como está.
(function () {
  'use strict';
  var E = window.CC_ENV || {};
  if (!E.supabaseUrl || !E.anonKey) return;
  var h = { apikey: E.anonKey, Accept: 'application/json' };
  if (String(E.anonKey).indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + E.anonKey;
  var ruta = location.pathname.replace(/index\.html$/, '');
  if (ruta.charAt(ruta.length - 1) !== '/') ruta += '/';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function aplicarPortada(s) {
    var h1 = document.querySelector('.portada-bajo h1');
    if (h1 && s.hero_titulo) { h1.removeAttribute('data-i18n'); h1.textContent = s.hero_titulo; }
    if (s.hero_foto) {
      // La foto de administración sustituye la imagen de fondo de la portada.
      var pt = document.getElementById('portada');
      if (pt) pt.style.backgroundImage = 'url("' + String(s.hero_foto).replace(/["\\()]/g, '') + '")';
    }
    if (s.carrusel && s.carrusel.length) {
      var c = document.querySelector('#blog-destacado .carrusel');
      if (c) {
        c.innerHTML = s.carrusel.filter(function (x) { return x && x.url; }).map(function (x) {
          return '<a class="carrusel-tarjeta" href="' + esc(x.url) + '">' +
            (x.foto ? '<img src="' + esc(x.foto) + '" alt="" loading="lazy" style="width:100%;height:auto;border-radius:8px">' : '') +
            '<span class="carrusel-tit">' + esc(x.titulo || '') + '</span>' +
            (x.texto ? '<span class="carrusel-res">' + esc(x.texto) + '</span>' : '') +
            '<span class="carrusel-ver">Leer artículo →</span></a>';
        }).join('');
      }
    }
  }

  function aplicarNosotros(s) {
    if (s.nosotros_foto) { var im = document.querySelector('.equipo-foto img'); if (im) im.src = s.nosotros_foto; }
    if (s.licencia_texto) { var p = document.querySelector('#licencia p'); if (p) p.textContent = s.licencia_texto; }
  }

  function aplicarBlog(s) {
    var url = s.blog_fotos && s.blog_fotos[ruta];
    if (!url) return;
    var main = document.querySelector('main');
    var h1 = main && main.querySelector('h1');
    if (!h1) return;
    var fig = document.createElement('figure');
    fig.className = 'blog-foto';
    fig.innerHTML = '<img src="' + esc(url) + '" alt="" loading="lazy">';
    h1.parentNode.insertBefore(fig, h1.nextSibling);
  }

  fetch(E.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/config?clave=eq.sitio&select=valor', { headers: h })
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (d) {
      var s = Array.isArray(d) && d[0] && d[0].valor;
      if (!s) return;
      if (ruta === '/') aplicarPortada(s);
      else if (ruta === '/nosotros/') aplicarNosotros(s);
      else if (ruta.indexOf('/blog/') === 0 && ruta !== '/blog/') aplicarBlog(s);
    })
    .catch(function () {});
})();
