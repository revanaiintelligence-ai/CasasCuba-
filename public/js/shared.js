/* CasasCuba – utilidades compartidas (navegador + funciones de Netlify + pruebas) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TIPOS = {
    casa: 'Casa', casa_semi: 'Casa semiindependiente', biplanta: 'Biplanta', apartamento: 'Apartamento', penthouse: 'Penthouse',
    duplex: 'Dúplex', villa: 'Villa', mansion: 'Mansión o residencia de lujo', edificio: 'Edificio', terreno: 'Terreno',
    local: 'Local comercial', oficina: 'Oficina', hostal: 'Hostal o alojamiento', finca: 'Finca', otro: 'Otro'
  };
  var BIPLANTA_NIVEL = { bajos: 'Bajos de biplanta', altos: 'Altos de biplanta', completa: 'Biplanta completa' };
  var ANIO_TIPO = { exacto: 'Año exacto conocido', aproximado: 'Año aproximado', desconocido: 'Año desconocido' };
  var CALIDAD = { estandar: 'Estándar', media: 'Media', alta: 'Alta', premium: 'Premium' };
  var DESTINO_EDIFICIO = {
    residencial: 'Edificio residencial', no_residencial: 'Edificio no residencial', mixto: 'Edificio de uso mixto',
    oficinas: 'Edificio de oficinas', comercial: 'Edificio comercial', industrial: 'Edificio industrial',
    alojamiento: 'Edificio de alojamiento', otro: 'Otro'
  };
  var ESTILOS = ['Colonial', 'Republicano', 'Tradicional cubano', 'Clásico', 'Moderno', 'Contemporáneo', 'Minimalista', 'Ecléctico', 'Art déco', 'Neoclásico', 'Industrial', 'Mediterráneo', 'Otro'];
  var CONSERVACION = ['Obra nueva', 'Recién construida', 'Recién remodelada', 'Remodelada integralmente', 'Remodelada parcialmente', 'Excelente estado', 'Buen estado', 'Habitable', 'Necesita reparaciones', 'Necesita remodelación integral'];
  var OPERACIONES = { venta: 'Venta', alquiler: 'Alquiler' };
  var ESTADOS = {
    borrador: 'Borrador', pendiente: 'Pendiente de publicación', publicado: 'Publicado',
    reservado: 'Reservado', vendido: 'Vendido', alquilado: 'Alquilado', retirado: 'Retirado'
  };
  var ESTADOS_PUBLICOS = ['publicado', 'reservado', 'vendido', 'alquilado']; // tienen ficha pública
  var ESTADOS_CATALOGO = ['publicado', 'reservado'];                          // aparecen en el listado
  var MONEDAS = ['USD', 'EUR', 'MLC', 'CUP'];
  var VERIFICACION = {
    1: 'Información verificada',
    2: 'Propiedad visitada',
    3: 'Documentación completa verificada',
    4: 'Documentación notarialmente verificada'
  };
  var CARACT_BOOL = {
    garaje: 'Garaje', terraza: 'Terraza', patio: 'Patio', jardin: 'Jardín', piscina: 'Piscina', cisterna: 'Cisterna',
    balcon: 'Balcón', portal: 'Portal', placa_libre: 'Placa libre', gimnasio: 'Gimnasio', patio_tierra: 'Patio de tierra',
    azotea: 'Azotea', cuarto_servicio: 'Cuarto de servicio', planta_electrica: 'Planta eléctrica', tanque_elevado: 'Tanque elevado',
    calentador_solar: 'Calentador solar', aire_acondicionado: 'Aire acondicionado', ascensor: 'Ascensor', seguridad_24h: 'Seguridad 24 h'
  };
  var CARACT_TEXTO = {
    agua: 'Agua', electricidad: 'Electricidad', climatizacion: 'Climatización',
    mobiliario: 'Mobiliario', seguridad: 'Seguridad', respaldo_energetico: 'Respaldo energético'
  };

  var MENSAJE_POR_DEFECTO =
    'Hola, estoy interesado/a en esta propiedad de CasasCuba Real Estate.\n\n' +
    'Referencia: {referencia}\nPropiedad: {titulo}\nPrecio: {precio}\nUbicación: {ubicacion}\nEnlace: {enlace}\n\n' +
    'Me gustaría recibir más información y coordinar una visita.';

  var CONFIG_POR_DEFECTO = {
    agencia_nombre: 'CasasCuba Real Estate',
    eslogan: 'Propiedades verificadas. Gestión profesional.',
    presentacion: 'CasasCuba Real Estate publica propiedades en venta y alquiler con información revisada y atención directa por WhatsApp.',
    email: '',
    whatsapp_general: '',
    mensaje_whatsapp: ''
  };

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatoNumero(n) {
    n = Number(n);
    if (!isFinite(n)) return '';
    var neg = n < 0; n = Math.abs(n);
    var ent = Math.floor(n);
    var dec = Math.round((n - ent) * 100);
    if (dec === 100) { ent += 1; dec = 0; }
    var s = String(ent).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    if (dec) s += ',' + String(dec).padStart(2, '0');
    return (neg ? '-' : '') + s;
  }

  // Nunca convierte monedas: muestra el precio tal como fue registrado.
  function formatoPrecio(precio, moneda) {
    if (precio == null || precio === '' || !moneda) return 'Precio a consultar';
    return formatoNumero(precio) + ' ' + moneda;
  }

  function ubicacionCorta(p) {
    return [p.municipio, p.zona].filter(Boolean).join(', ');
  }
  function ubicacionLarga(p) {
    return [p.zona, p.municipio, p.provincia].filter(Boolean).join(', ');
  }

  function normalizarWhatsApp(s) {
    var d = String(s || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.length === 8 && d.charAt(0) === '5') d = '53' + d; // móvil cubano sin prefijo
    return d;
  }

  function enlacePropiedad(origin, referencia) {
    return String(origin || '').replace(/\/+$/, '') + '/p/' + encodeURIComponent(referencia);
  }

  function mensajeWhatsApp(p, plantilla, enlace) {
    var t = plantilla && String(plantilla).trim() ? plantilla : MENSAJE_POR_DEFECTO;
    var vals = {
      referencia: p.referencia || '',
      titulo: p.titulo || '',
      precio: formatoPrecio(p.precio, p.moneda),
      ubicacion: ubicacionCorta(p),
      enlace: enlace || ''
    };
    return t.replace(/\{(referencia|titulo|precio|ubicacion|enlace)\}/g, function (_, k) { return vals[k]; });
  }

  function waLink(numero, mensaje) {
    var n = normalizarWhatsApp(numero);
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(mensaje || '');
  }

  // Número que atiende esta propiedad: propio > representante > general > primer representante activo
  function numeroDeContacto(p, cfg, repsActivos) {
    if (p && p.whatsapp_override && normalizarWhatsApp(p.whatsapp_override)) return p.whatsapp_override;
    if (p && p.representante && p.representante.whatsapp) return p.representante.whatsapp;
    if (cfg && cfg.whatsapp_general) return cfg.whatsapp_general;
    if (repsActivos && repsActivos.length) return repsActivos[0].whatsapp;
    return '';
  }

  function referenciaValida(ref) {
    return /^CC-\d{4,8}$/.test(String(ref || ''));
  }

  function fotoUrl(supabaseUrl, path) {
    if (!path) return '';
    return String(supabaseUrl).replace(/\/+$/, '') + '/storage/v1/object/public/fotos/' +
      String(path).split('/').map(encodeURIComponent).join('/');
  }

  function urlSegura(u) {
    try {
      var x = new URL(String(u).trim());
      return (x.protocol === 'http:' || x.protocol === 'https:') ? x.href : '';
    } catch (e) { return ''; }
  }

  function recortar(texto, max) {
    var t = String(texto || '').replace(/\s+/g, ' ').trim();
    if (t.length <= max) return t;
    return t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  }

  function sanitizarBusqueda(s) {
    return String(s || '').replace(/[,()*%\\:"']/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  }

  // Construye la consulta PostgREST del catálogo público (filtros reales en el servidor).
  function consultaCatalogo(f, opts) {
    f = f || {}; opts = opts || {};
    var porPagina = opts.porPagina || 12;
    var pagina = opts.pagina || 0;
    var q = new URLSearchParams();
    q.set('select',
      'id,referencia,titulo,tipo,operacion,estado,destacada,provincia,municipio,zona,precio,moneda,' +
      'habitaciones,banos,superficie_construida,publicada_at,render_comercial_path,render_familiar_path,fotos(path,thumb_path,principal,orden)');
    q.set('fotos.order', 'principal.desc,orden.asc');
    q.set('fotos.limit', '1');
    q.append('estado', 'in.(' + ESTADOS_CATALOGO.join(',') + ')');

    ['provincia', 'municipio', 'zona', 'tipo', 'operacion'].forEach(function (k) {
      if (f[k]) q.append(k, 'eq.' + f[k]);
    });
    if (f.destacada) q.append('destacada', 'eq.true');

    // El rango de precio solo tiene sentido dentro de una moneda: no se convierte nada.
    if (f.moneda) {
      q.append('moneda', 'eq.' + f.moneda);
      if (f.precioMin !== '' && f.precioMin != null && isFinite(Number(f.precioMin))) q.append('precio', 'gte.' + Number(f.precioMin));
      if (f.precioMax !== '' && f.precioMax != null && isFinite(Number(f.precioMax))) q.append('precio', 'lte.' + Number(f.precioMax));
    }
    if (f.habitaciones) q.append('habitaciones', 'gte.' + parseInt(f.habitaciones, 10));
    if (f.banos) q.append('banos', 'gte.' + parseInt(f.banos, 10));
    Object.keys(CARACT_BOOL).forEach(function (k) { if (f[k]) q.append(k, 'eq.true'); });

    var b = sanitizarBusqueda(f.busqueda);
    if (b) {
      q.set('or', '(titulo.ilike.*' + b + '*,municipio.ilike.*' + b + '*,zona.ilike.*' + b + '*,referencia.ilike.*' + b + '*)');
    }

    var orden = f.orden || 'recientes';
    if (orden === 'precio_asc' && f.moneda) q.set('order', 'precio.asc.nullslast,publicada_at.desc.nullslast');
    else if (orden === 'precio_desc' && f.moneda) q.set('order', 'precio.desc.nullslast,publicada_at.desc.nullslast');
    else q.set('order', 'publicada_at.desc.nullslast,created_at.desc');

    q.set('limit', String(porPagina));
    q.set('offset', String(pagina * porPagina));
    return q.toString();
  }

  return {
    TIPOS: TIPOS, BIPLANTA_NIVEL: BIPLANTA_NIVEL, ANIO_TIPO: ANIO_TIPO, CALIDAD: CALIDAD, DESTINO_EDIFICIO: DESTINO_EDIFICIO, ESTILOS: ESTILOS, CONSERVACION: CONSERVACION, OPERACIONES: OPERACIONES, ESTADOS: ESTADOS, ESTADOS_PUBLICOS: ESTADOS_PUBLICOS,
    ESTADOS_CATALOGO: ESTADOS_CATALOGO, MONEDAS: MONEDAS, VERIFICACION: VERIFICACION,
    CARACT_BOOL: CARACT_BOOL, CARACT_TEXTO: CARACT_TEXTO,
    MENSAJE_POR_DEFECTO: MENSAJE_POR_DEFECTO, CONFIG_POR_DEFECTO: CONFIG_POR_DEFECTO,
    escapeHtml: escapeHtml, formatoNumero: formatoNumero, formatoPrecio: formatoPrecio,
    ubicacionCorta: ubicacionCorta, ubicacionLarga: ubicacionLarga,
    normalizarWhatsApp: normalizarWhatsApp, enlacePropiedad: enlacePropiedad,
    mensajeWhatsApp: mensajeWhatsApp, waLink: waLink, numeroDeContacto: numeroDeContacto,
    referenciaValida: referenciaValida, fotoUrl: fotoUrl, urlSegura: urlSegura,
    recortar: recortar, sanitizarBusqueda: sanitizarBusqueda, consultaCatalogo: consultaCatalogo
  };
});

// Medición de visitas (Cloudflare Web Analytics): sin cookies, solo en páginas públicas (no en el panel).
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  // Este navegador queda sin medir al abrir el panel (/admin); ?medir=1 lo vuelve a medir.
  try {
    if (location.pathname.indexOf('/admin') === 0) localStorage.setItem('cc-no-medir', '1');
    if (new URLSearchParams(location.search).get('medir') === '1') localStorage.removeItem('cc-no-medir');
  } catch (e) {}
  if (location.pathname.indexOf('/admin') === 0) return;
  try { if (localStorage.getItem('cc-no-medir') === '1') return; } catch (e) {}
  var s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.setAttribute('data-cf-beacon', JSON.stringify({ token: 'f8e2032a4ece4f138d27d60faaed05d5' }));
  document.head.appendChild(s);
})();
