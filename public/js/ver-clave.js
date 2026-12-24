// Cuenta de cliente: botón de ojo para ver u ocultar la palabra clave mientras se escribe.
(function () {
  var ojoAbierto = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var ojoCerrado = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a19.8 19.8 0 0 1 4.22-5.19M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 7 11 7a19.8 19.8 0 0 1-3.17 4.19M1 1l22 22"/></svg>';

  document.querySelectorAll('input[type="password"]').forEach(function (campo) {
    var envoltura = document.createElement('span');
    envoltura.className = 'clave-envoltura';
    campo.parentNode.insertBefore(envoltura, campo);
    envoltura.appendChild(campo);

    var boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'clave-ojo';
    boton.setAttribute('aria-label', 'Mostrar palabra clave');
    boton.setAttribute('aria-pressed', 'false');
    boton.innerHTML = ojoAbierto;
    envoltura.appendChild(boton);

    boton.addEventListener('click', function () {
      var mostrar = campo.type === 'password';
      campo.type = mostrar ? 'text' : 'password';
      boton.setAttribute('aria-pressed', String(mostrar));
      boton.setAttribute('aria-label', mostrar ? 'Ocultar palabra clave' : 'Mostrar palabra clave');
      boton.innerHTML = mostrar ? ojoCerrado : ojoAbierto;
      campo.focus();
    });
  });
})();
