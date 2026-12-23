// Pantalla de arranque: muestra el GIF mientras carga la portada.
// Se muestra una vez por sesión de la aplicación y dura al menos 1,5 s.
(function () {
  'use strict';
  var el = document.getElementById('arranque');
  if (!el) return;
  try {
    if (sessionStorage.getItem('cc-arranque')) { el.remove(); return; }
    sessionStorage.setItem('cc-arranque', '1');
  } catch (x) { /* sin almacenamiento: se muestra igual */ }
  var inicio = Date.now();
  var ocultado = false;
  function ocultar() {
    if (ocultado) return;
    ocultado = true;
    var resta = Math.max(0, 1500 - (Date.now() - inicio));
    setTimeout(function () {
      el.classList.add('salir');
      setTimeout(function () { el.remove(); }, 450);
    }, resta);
  }
  if (document.readyState === 'complete') ocultar();
  else window.addEventListener('load', ocultar);
  setTimeout(ocultar, 4000);
})();
