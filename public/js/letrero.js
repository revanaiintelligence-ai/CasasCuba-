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
    try { return localStorage.getItem('cc-idioma') === 'en' ? 'en' : 'es'; } catch (e) { return 'es'; }
  }
  function mostrar() {
    var lista = frases[idioma()];
    el.textContent = lista[i % lista.length];
  }
  mostrar();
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
