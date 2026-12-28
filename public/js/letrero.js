// Letrero dinámico de la portada: cambia cada pocos segundos según el idioma elegido (ES / EN).
(function () {
  var el = document.getElementById('letrero');
  if (!el) return;
  var frases = {
    es: ['Propiedades verificadas', 'Gestión inmobiliaria profesional', 'Búsqueda personalizada de propiedades'],
    en: ['Verified properties', 'Professional real estate management', 'Personalized property search']
  };
  var i = 0;
  function idioma() {
    // Las preferencias se guardan en JSON (p. ej. "en"), así que hay que leerlas con JSON.parse.
    try { return JSON.parse(localStorage.getItem('cc-idioma')) === 'en' ? 'en' : 'es'; } catch (e) { return 'es'; }
  }
  function mostrar() {
    var lista = frases[idioma()];
    el.textContent = lista[i % lista.length];
  }
  mostrar();
  document.addEventListener('cc-idioma', mostrar);
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(function () {
    el.classList.add('oculto');
    setTimeout(function () {
      i++;
      mostrar();
      el.classList.remove('oculto');
    }, 600);
  }, 4000);
})();
