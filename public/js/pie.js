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
