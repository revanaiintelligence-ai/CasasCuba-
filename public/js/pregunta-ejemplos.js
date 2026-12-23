// Portada: escribe ejemplos de preguntas dentro del campo "Pregunta a CasasCuba", uno tras otro.
(function () {
  var campo = document.getElementById('pq');
  if (!campo) return;
  var frases = [
    'Ej.: casa de 3 habitaciones en Miramar',
    'Ej.: apartamento en Vedado hasta 100 000 USD',
    'Ej.: penthouse con terraza en Siboney',
    'Ej.: casa con garaje en Playa',
    'Ej.: finca o terreno cerca de La Habana',
    'Ej.: local comercial para alquilar'
  ];
  // Si el cliente prefiere menos movimiento, se deja un ejemplo fijo.
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var i = 0, pos = 0, borrando = false, pausa = 0;
  function paso() {
    if (document.activeElement === campo || campo.value) { setTimeout(paso, 400); return; }
    var texto = frases[i];
    if (!borrando) {
      pos++;
      campo.placeholder = texto.slice(0, pos);
      if (pos === texto.length) { borrando = true; return setTimeout(paso, 1800); }
      return setTimeout(paso, 55);
    }
    pos--;
    campo.placeholder = texto.slice(0, pos);
    if (pos === 0) { borrando = false; i = (i + 1) % frases.length; return setTimeout(paso, 400); }
    setTimeout(paso, 25);
  }
  campo.placeholder = frases[0].slice(0, 1);
  pos = 1;
  setTimeout(paso, 1200);
})();
