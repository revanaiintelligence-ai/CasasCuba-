// Registra el service worker (instalación de la app en Android y uso sin conexión).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  });
}

// Aviso discreto para instalar la app (solo si el navegador lo permite).
(function () {
  var CLAVE = 'cc-instalar-cerrado';
  window.addEventListener('beforeinstallprompt', function (ev) {
    try { if (localStorage.getItem(CLAVE)) return; } catch (e) {}
    ev.preventDefault();
    window.CC_INSTALAR = ev;
    var aviso = document.createElement('div');
    aviso.className = 'aviso-instalar';
    aviso.innerHTML = '<p>Instale CasasCuba en su teléfono para verla como una aplicación.</p><div><button type="button" class="btn" id="ins-ok">Instalar</button><button type="button" class="btn btn-sec" id="ins-no">Ahora no</button></div>';
    document.body.appendChild(aviso);
    aviso.querySelector('#ins-ok').addEventListener('click', function () {
      try { localStorage.setItem(CLAVE, '1'); } catch (e) {}
      aviso.remove();
      ev.prompt();
    });
    aviso.querySelector('#ins-no').addEventListener('click', function () { try { localStorage.setItem(CLAVE, '1'); } catch (e) {} aviso.remove(); });
  });
})();

// Una vez instalada, el aviso no vuelve a salir.
window.addEventListener('appinstalled', function () {
  try { localStorage.setItem('cc-instalar-cerrado', '1'); } catch (e) {}
});
