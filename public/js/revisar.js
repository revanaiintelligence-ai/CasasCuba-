// Revisión de concordancia antes de publicar. Solo SUGIERE; nunca cambia el texto sin que la persona lo acepte.
(function (raiz) {
  var PALABRAS = ('casa casas habitacion habitaciones habitación baño baños con sin por para de del en y o a al el la los las un una uno dos tres cuatro cinco seis siete ocho nueve diez ' +
    'portal patio terraza garaje cocina sala comedor cuarto cuartos balcón azotea apartamento apartamentos terreno terrenos local oficina edificio precio dólares dolares euros metros cuadrados ' +
    'planta piso céntrico centrico excelente estado reparado reparada nueva nuevo nuevos nuevas buen buena bien muy cerca vista mar zona municipio provincia alquiler venta vendo alquilo busco ' +
    'presupuesto contacto tiene tienen incluye también tambien aire acondicionado agua corriente cisterna placa cerrada escalera ciudad habana vedado centro reformada reformado ' +
    'cerrado cerrada amplia amplio grande pequeña pequeño familia dormitorio dormitorios sala-comedor marquesina jardín jardin frente lateral fondo esquina solar ' +
    'propiedad propiedades inmueble precio negociable mensaje hola buenas quiero necesito mi mis su sus es son hay ser estar').split(/\s+/);
  var DICC = {}; PALABRAS.forEach(function (p) { DICC[norm(p)] = p; }); // clave sin tildes, valor con tildes
  // Confusiones de palabra real: solo se sugieren si el texto trata de inmuebles
  var CONFUSION = { caza: 'casa', cazas: 'casas', hay: 'hay' };
  var CONTEXTO = /(habitaci|cuarto|ba[nñ]o|precio|d[oó]lar|metro|dormitor|mensaje|alquil|vend)/i;

  function norm(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function dist(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 0; j <= n; j++) { d[0][j] = j; }
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    return d[m][n];
  }
  function mejor(palabra) {
    var k = norm(palabra), max = k.length <= 5 ? 1 : 2, mejorP = null, mejorD = 99;
    Object.keys(DICC).forEach(function (c) {
      var d = dist(k, c);
      if (d > 0 && d <= max && d < mejorD) { mejorD = d; mejorP = c; }
    });
    return mejorP;
  }
  function plural(p) {
    var n = norm(p);
    if (/[aeiouáéíóú]$/.test(n)) return n + 's';
    return n + 'es';
  }
  function singular(p) { var n = norm(p); return /es$/.test(n) ? n.slice(0, -2) : n.replace(/s$/, ''); }

  // Devuelve [{inicio, fin, original, sugerido, motivo}] sin modificar el texto
  function revisar(texto) {
    var out = [], re = /[\p{L}\d]+/gu, m, tokens = [];
    while ((m = re.exec(texto)) !== null) tokens.push({ t: m[0], i: m.index });
    var contexto = CONTEXTO.test(texto);
    tokens.forEach(function (tk, idx) {
      var w = tk.t, k = norm(w), sug = null, motivo = '';
      if (/^\d+$/.test(w)) {
        var sig = tokens[idx + 1];
        if (sig) {
          var n = parseInt(w, 10), sk = norm(sig.t);
          if (n === 1 && DICC[singular(sk)]) { sug = DICC[singular(sk)]; motivo = 'concordancia en singular'; }
          
          if (n > 1 && DICC[sk] && DICC[plural(sk)] && sk !== norm(DICC[plural(sk)])) { sug = DICC[plural(sk)]; motivo = 'concordancia en plural'; }
        }
      } else if (/^[\p{Lu}]/u.test(w) && w.length > 3 && idx > 0) {
        // Nombres propios: no se corrigen
      } else if (CONFUSION[k] && contexto) {
        sug = CONFUSION[k]; motivo = 'palabra posiblemente equivocada';
      } else if (!DICC[k]) {
        var c = mejor(w);
        if (c) { sug = DICC[c]; motivo = 'posible error de escritura'; }
      }
      if (sug && norm(sug) !== k) {
        out.push({ inicio: tk.i, fin: tk.i + w.length, original: w, sugerido: sug, motivo: motivo });
      }
    });
    return out;
  }
  function aplicar(texto, sugerencias) {
    var s = texto;
    sugerencias.slice().sort(function (a, b) { return b.inicio - a.inicio; }).forEach(function (x) {
      s = s.slice(0, x.inicio) + x.sugerido + s.slice(x.fin);
    });
    return s;
  }
  var api = { revisar: revisar, aplicar: aplicar, norm: norm, dist: dist };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.CC_REVISAR = api;
})(typeof window !== 'undefined' ? window : globalThis);
