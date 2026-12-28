// Preferencias del visitante: tema, idioma, favoritos y alertas de precio.
// Todo lo que se guarda aquí es del propio navegador (no se comparte entre personas).
// Se carga sin "defer" para que window.CC_FAV exista antes de pintar el catálogo.
(function () {
  var ENV = window.CC_ENV || {};
  var CLAVE_FAV = 'cc-favoritos', CLAVE_TEMA = 'cc-tema', CLAVE_IDIOMA = 'cc-idioma';
  var HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.9c0 5.6-7.5 10-7.5 10z"/></svg>';

  function leer(clave, def) { try { var v = JSON.parse(localStorage.getItem(clave)); return v == null ? def : v; } catch (e) { return def; } }
  function guardar(clave, v) { try { localStorage.setItem(clave, JSON.stringify(v)); } catch (e) {} }

  // ---------- Favoritos ----------
  var FAV = {
    lista: function () { var v = leer(CLAVE_FAV, []); return Array.isArray(v) ? v : []; },
    es: function (ref) { return FAV.lista().indexOf(ref) > -1; },
    alternar: function (ref) {
      var l = FAV.lista(), i = l.indexOf(ref);
      if (i > -1) l.splice(i, 1); else l.unshift(ref);
      guardar(CLAVE_FAV, l.slice(0, 200));
      return i === -1;
    },
    botonHtml: function (ref) {
      var on = FAV.es(ref);
      return '<button class="fav" type="button" data-ref="' + ref.replace(/"/g, '') + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Quitar de favoritos' : 'Guardar en favoritos') + '">' + HEART + '</button>';
    }
  };
  window.CC_FAV = FAV;

  // ---------- Tema ----------
  function aplicarTema(t) {
    document.documentElement.setAttribute('data-tema', t);
    document.querySelectorAll('[data-set-tema]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-set-tema') === t)); });
  }
  function tema() { return leer(CLAVE_TEMA, 'oscuro') === 'claro' ? 'claro' : 'oscuro'; }

  // ---------- Idioma (solo textos de la interfaz; el contenido sigue en español) ----------
  var IDIOMA = {
    es: { nuevos: 'Gestión Inmobiliaria en Cuba', h1Inicio: 'CasasCuba Real Estate Propiedades Verificadas', comprarPill: 'Quiero comprar propiedad', venderPill: 'Quiero vender propiedad', destacados: 'Destacados', verTodo: 'Ver todo', prontoDest: 'Pronto verá propiedades destacadas aquí.', buscar: 'Buscar por zona o precio', favIntro: 'Propiedades que guardó. Cuando quiera avanzar, escriba al asesor de cada una.', favVacio: 'Todavía no ha guardado propiedades. Pulse el corazón en cualquier propiedad del catálogo.', vaciar: 'Vaciar lista', filtros: 'Filtros', ordenar: 'Ordenar', todas: 'Todas las propiedades', administrador: 'Administrador', accesos: 'Accesos', inicio: 'Inicio', catalogo: 'Catálogo', favoritos: 'Favoritos', blog: 'Blog', mas: 'Más', ajustes: 'Ajustes',
          tema: 'Tema', claro: 'Claro', oscuro: 'Oscuro', idioma: 'Idioma', alertas: 'Alertas de precio',
          alertasTxt: 'Le avisamos cuando haya propiedades nuevas dentro de su rango de precio.',
          vender: 'Vender mi propiedad', comprar: 'Buscar propiedad', verificacion: 'Verificación', criterio: 'Criterio inmobiliario',
          nosotros: 'Nosotros', contacto: 'Contacto', cerrar: 'Cerrar', guardados: 'Lo que guardaste',
          sinFav: 'Todavía no ha guardado propiedades. Pulse el corazón en cualquier propiedad del catálogo.',
          verCatalogo: 'Ver catálogo', quieroComprar: 'Quiero comprar', quieroVender: 'Quiero vender',
          buscar: 'Buscar por zona o precio', minimo: 'Precio mínimo', maximo: 'Precio máximo', moneda: 'Moneda',
          zona: 'Zona de interés (opcional)', nombre: 'Nombre (opcional)', contactoLbl: 'WhatsApp o teléfono',
          activar: 'Activar alerta', guardado: 'Listo. Guardamos su alerta y le contactaremos.', error: 'No pudimos guardar la alerta. Inténtelo de nuevo.',
          preguntaPill1: '¿Qué casas hay en Miramar?', preguntaPill2: 'Apartamentos hasta 100 000 USD', preguntaPill3: '¿Cómo funciona la verificación?',
          catHero: 'Encuentre su próxima propiedad', catBusca: 'Busca por zona, municipio, referencia o título', buscarBtn: 'Buscar',
          ordRec: 'Más recientes', ordAsc: 'Precio ascendente', ordDesc: 'Precio descendente',
          hintOrden: 'Para ordenar por precio elija antes una moneda en los filtros (no se convierten monedas).',
          provincia: 'Provincia', municipio: 'Municipio', zonaReparto: 'Zona o reparto', tipoInmueble: 'Tipo de inmueble', operacion: 'Operación',
          monedaCat: 'Moneda', pmin: 'Precio mínimo', pmax: 'Precio máximo', sinLimite: 'Sin límite', habMin: 'Habitaciones (mín.)', banosMin: 'Baños (mín.)',
          optTodas: 'Todas', optTodos: 'Todos', optCualquiera: 'Cualquiera', optVentaAlq: 'Venta y alquiler', optVenta: 'Venta', optAlquiler: 'Alquiler',
          rangoPrecio: 'El rango de precio se aplica solo a la moneda elegida. Los precios no se convierten.', aplicarFiltros: 'Aplicar filtros', limpiar: 'Limpiar',
          sinCoincidencias: 'No hay propiedades que coincidan.', pruebeMenos: 'Pruebe con menos filtros o escríbanos por WhatsApp y le ayudamos a encontrar lo que busca.',
          verMas: 'Ver más propiedades', proximamente: 'Añadiremos más propiedades próximamente…', buscaAlgo: '¿Busca algo específico?',
          escribanosAyuda: 'Escríbanos y le ayudamos a encontrar la propiedad adecuada.', hablarWa: 'Hablar por WhatsApp',
          sinFoto: 'Sin fotografía', pgFtSub: "Gestión inmobiliaria residencial · Cuba", pgOpinionH2: "Su opinión y la aplicación", pgInstalar: "Instalar aplicación", pgCompartirApp: "Compartir aplicación", pgIphone: "En iPhone: toque Compartir y luego “Añadir a pantalla de inicio”.", pgValora: "Valora el sitio", pgComentario: "Su comentario (opcional)", pgNombreOp: "Nombre (opcional)", pgContactoOp: "Correo o WhatsApp (solo para responderte, no se publica)", pgRevisamos: "Revisamos cada opinión antes de publicarla.", pgEnviarOp: "Enviar opinión", pgSolicitudes: "Solicitudes", pgCanal: "Canal", pgTraducir: "Traducir esta página", pgTelefono: "Teléfono", pgCorreo: "Correo", pgCompraH1: "¿Qué propiedad está buscando?", pgCompraTxt: "Indique su presupuesto, zonas de interés y características principales para orientar la búsqueda.", pgQueBusca: "Qué busca", pgZonaInteres: "Zona de interés", pgPresupuesto: "Presupuesto", pgCaracteristicas: "Características principales", pgNombre: "Nombre", pgNumeroWa: "Número de WhatsApp o teléfono", pgCanalPref: "Canal preferido", pgEnviarSol: "Enviar solicitud", pgVenderH1: "Presente su propiedad", pgVenderTxt: "Comparta los datos iniciales. Nuestro equipo revisará la información y se comunicará con usted para valorar los siguientes pasos.", pgDatosIniciales: "Datos iniciales de su inmueble", pgCompleteTxt: "Complete la información disponible. Nuestro equipo revisará los datos y se comunicará con usted para valorar los próximos pasos.", pgObligatorios: "* Campos obligatorios.", pgTipoProp: "Tipo de propiedad", pgUbicacion: "Ubicación", pgInfoAdic: "Información adicional", pgFotosProp: "Fotos de la propiedad (hasta 4, JPG, PNG o WebP; solo las ve el equipo)", pgEnviar: "Enviar", pgLegalVender: "Enviar este formulario no constituye un contrato de intermediación ni implica que la propiedad haya sido aceptada o verificada. Las condiciones de gestión se acuerdan por separado.", pgContactoH1: "Estamos en contacto.", pgContactoTxt: "Puede escribirnos por WhatsApp para consultas sobre propiedades, captación o coordinación de visitas.", pgAgenteRolando: "Agente principal · Rolando", pgAgenteYanela: "Agente principal · Yanela", pgConsultasInm: "Consultas inmobiliarias y coordinación.", pgContactarWa: "Contactar al WhatsApp", pgPresentarProp: "Presentar una propiedad", pgEnviarCompra: "Enviar solicitud de compra", pgVerifH1: "Cuatro niveles de verificación", pgVerifTxt: "El distintivo informa al interesado sobre las comprobaciones realizadas hasta ese momento. Cada nivel tiene un alcance concreto.", pgNv1: "01 — Información verificada", pgNv1Txt: "Se contrastaron los datos principales de la propiedad con la información facilitada por la fuente correspondiente.", pgNv2: "02 — Propiedad visitada", pgNv2Txt: "Un representante realizó una visita al inmueble y observó sus características y condiciones visibles.", pgNv3: "03 — Documentación completa verificada", pgNv3Txt: "Se revisó la documentación disponible y los elementos documentales requeridos para continuar el proceso.", pgNv4: "04 — Documentación notarialmente verificada", pgNv4Txt: "La documentación fue sometida a comprobación notarial en la fase correspondiente del proceso.", pgImportante: "Importante:", pgVerPublicadas: "Ver propiedades publicadas", preguntaH2: 'Pregunta a CasasCuba', preguntaTxt: 'Escriba lo que busca y nuestro asistente le responde con propiedades de nuestro catálogo. Puede hacer 5 preguntas al día. Para una respuesta más precisa, indique zona, precio y número de habitaciones.', suPregunta: 'Su pregunta', ejPregunta: 'Ej.: casa de 3 habitaciones en Miramar', delBlog: 'Del blog', verTodo: 'Ver todo', mapaH2: 'Propiedades en el mapa', mapaTxt: 'Cada círculo muestra una zona aproximada de 300 m. La ubicación exacta solo se comparte en privado.', mapaVacio: 'Todavía no hay propiedades marcadas en el mapa.', explorarProp: 'Explorar Propiedades', venderProp: 'Vender mi Propiedad', valVerif: 'Información Verificada', valAsesoria: 'Asesoría Profesional', valInv: 'Inversión Segura', verFoto: 'Foto', verRenderC: 'Render comercial', verRenderF: 'Render familiar', rendLey: 'Recreación ilustrativa', reservada: 'Reservada', habTxt: 'hab.', banosTxt: 'baños', cargando: 'Cargando…',
          mostrando: 'Mostrando {n} de {t} propiedades', errorCat: 'No se pudo cargar el catálogo. Revise su conexión e inténtelo de nuevo.' },
    en: { nuevos: 'Real estate management in Cuba', h1Inicio: 'CasasCuba Real Estate Verified Properties', comprarPill: 'I want to buy a property', venderPill: 'I want to sell a property', destacados: 'Featured', verTodo: 'See all', prontoDest: 'Featured properties will appear here soon.', buscar: 'Search by area or price', favIntro: 'Properties you saved. When you are ready, contact each property\'s advisor.', favVacio: 'You have not saved any properties yet. Tap the heart on any property in the catalog.', vaciar: 'Clear list', filtros: 'Filters', ordenar: 'Sort by', todas: 'All properties', administrador: 'Administrator', accesos: 'Shortcuts', inicio: 'Home', catalogo: 'Catalog', favoritos: 'Favorites', blog: 'Blog', mas: 'More', ajustes: 'Settings',
          tema: 'Theme', claro: 'Light', oscuro: 'Dark', idioma: 'Language', alertas: 'Price alerts',
          alertasTxt: 'We will let you know when new properties are listed within your price range.',
          vender: 'Sell my property', comprar: 'Find a property', verificacion: 'Verification', criterio: 'Real estate approach',
          nosotros: 'About', contacto: 'Contact', cerrar: 'Close', guardados: 'What you saved',
          sinFav: 'You have not saved any properties yet. Tap the heart on any property in the catalog.',
          verCatalogo: 'View catalog', quieroComprar: 'I want to buy', quieroVender: 'I want to sell',
          buscar: 'Search by area or price', minimo: 'Minimum price', maximo: 'Maximum price', moneda: 'Currency',
          zona: 'Area of interest (optional)', nombre: 'Name (optional)', contactoLbl: 'WhatsApp or phone',
          activar: 'Activate alert', guardado: 'Done. We saved your alert and will contact you.', error: 'We could not save the alert. Please try again.',
          preguntaPill1: 'What houses are there in Miramar?', preguntaPill2: 'Apartments up to 100,000 USD', preguntaPill3: 'How does property verification work?',
          catHero: 'Find your next property', catBusca: 'Search by area, municipality, reference or title', buscarBtn: 'Search',
          ordRec: 'Most recent', ordAsc: 'Price: low to high', ordDesc: 'Price: high to low',
          hintOrden: 'To sort by price, first choose a currency in the filters (currencies are not converted).',
          provincia: 'Province', municipio: 'Municipality', zonaReparto: 'Area or neighborhood', tipoInmueble: 'Property type', operacion: 'Transaction',
          monedaCat: 'Currency', pmin: 'Minimum price', pmax: 'Maximum price', sinLimite: 'No limit', habMin: 'Bedrooms (min.)', banosMin: 'Bathrooms (min.)',
          optTodas: 'All', optTodos: 'All', optCualquiera: 'Any', optVentaAlq: 'Sale and rent', optVenta: 'Sale', optAlquiler: 'Rent',
          rangoPrecio: 'The price range applies only to the chosen currency. Prices are not converted.', aplicarFiltros: 'Apply filters', limpiar: 'Clear',
          sinCoincidencias: 'No properties match your search.', pruebeMenos: 'Try fewer filters or message us on WhatsApp and we will help you find what you need.',
          verMas: 'See more properties', proximamente: 'More properties will be added soon…', buscaAlgo: 'Looking for something specific?',
          escribanosAyuda: 'Write to us and we will help you find the right property.', hablarWa: 'Chat on WhatsApp',
          sinFoto: 'No photo', pgFtSub: "Residential real estate management · Cuba", pgOpinionH2: "Your feedback and the app", pgInstalar: "Install app", pgCompartirApp: "Share app", pgIphone: "On iPhone: tap Share, then “Add to Home Screen”.", pgValora: "Rate the site", pgComentario: "Your comment (optional)", pgNombreOp: "Name (optional)", pgContactoOp: "Email or WhatsApp (only to reply to you; not published)", pgRevisamos: "We review every comment before publishing it.", pgEnviarOp: "Send feedback", pgSolicitudes: "Requests", pgCanal: "Channel", pgTraducir: "Translate this page", pgTelefono: "Phone", pgCorreo: "Email", pgCompraH1: "Which property are you looking for?", pgCompraTxt: "Tell us your budget, areas of interest and main features so we can guide the search.", pgQueBusca: "What you are looking for", pgZonaInteres: "Area of interest", pgPresupuesto: "Budget", pgCaracteristicas: "Main features", pgNombre: "Name", pgNumeroWa: "WhatsApp or phone number", pgCanalPref: "Preferred channel", pgEnviarSol: "Send request", pgVenderH1: "Submit your property", pgVenderTxt: "Share the initial details. Our team will review the information and contact you to assess next steps.", pgDatosIniciales: "Initial property details", pgCompleteTxt: "Fill in the available information. Our team will review the details and contact you to assess next steps.", pgObligatorios: "* Required fields.", pgTipoProp: "Property type", pgUbicacion: "Location", pgInfoAdic: "Additional information", pgFotosProp: "Property photos (up to 4, JPG, PNG or WebP; only our team sees them)", pgEnviar: "Send", pgLegalVender: "Sending this form does not constitute a brokerage contract or mean that the property has been accepted or verified. Management terms are agreed separately.", pgContactoH1: "Get in touch.", pgContactoTxt: "You can message us on WhatsApp for property inquiries, listings or visit scheduling.", pgAgenteRolando: "Lead agent · Rolando", pgAgenteYanela: "Lead agent · Yanela", pgConsultasInm: "Property inquiries and coordination.", pgContactarWa: "Contact on WhatsApp", pgPresentarProp: "Submit a property", pgEnviarCompra: "Send purchase request", pgVerifH1: "Four verification levels", pgVerifTxt: "The badge tells the buyer which checks have been completed so far. Each level has a specific scope.", pgNv1: "01 — Verified information", pgNv1Txt: "The main property details were checked against the information provided by the relevant source.", pgNv2: "02 — Property visited", pgNv2Txt: "A representative visited the property and observed its visible features and condition.", pgNv3: "03 — Full documentation verified", pgNv3Txt: "The available documentation and the documents required to continue the process were reviewed.", pgNv4: "04 — Documentation verified by a notary", pgNv4Txt: "The documentation was checked by a notary at the relevant stage of the process.", pgImportante: "Important:", pgVerPublicadas: "View listed properties", preguntaH2: 'Ask CasasCuba', preguntaTxt: 'Tell us what you are looking for and our assistant will reply with properties from our catalog. You can ask 5 questions a day. For a more precise answer, include area, price and number of bedrooms.', suPregunta: 'Your question', ejPregunta: 'E.g.: 3-bedroom house in Miramar', delBlog: 'From the blog', verTodo: 'View all', mapaH2: 'Properties on the map', mapaTxt: 'Each circle shows an approximate area of 300 m. The exact location is shared privately only.', mapaVacio: 'There are no properties marked on the map yet.', explorarProp: 'Explore Properties', venderProp: 'Sell My Property', valVerif: 'Verified Information', valAsesoria: 'Professional Advice', valInv: 'Safe Investment', verFoto: 'Photo', verRenderC: 'Commercial render', verRenderF: 'Family render', rendLey: 'Illustrative rendering', reservada: 'Reserved', habTxt: 'bed.', banosTxt: 'baths', cargando: 'Loading…',
          mostrando: 'Showing {n} of {t} properties', errorCat: 'The catalog could not be loaded. Check your connection and try again.',
          nosH1: 'A responsible way to manage every real estate transaction.',
          nosP1: 'We do not see brokerage as simply listing a home and arranging a viewing. Our work is to organize the information, check what is within our reach, communicate honestly, and support owners and buyers throughout the process.',
          nosLead: 'Trust is built through concrete actions.',
          nosP2: 'This is the working method we aim to apply to every property and in every relationship with our clients.',
          nosC1T: '01 — Identification and initial verification',
          nosC1: 'We confirm the location of the property and check the property information against the documents provided. We review whether the owner and the person presenting themselves as owner correspond, as well as the declared data: surface area, layout, bedrooms, boundaries, and legalized areas or land, according to the documentation available.',
          nosC2T: '02 — Review of condition and quality',
          nosC2: 'When we visit a home, we observe its visible and functional conditions: water and electricity supply, roofs and ceilings, woodwork, installations, and any signs of moisture, deterioration, or defects. We record known advantages and disadvantages and communicate any limitation of the inspection. A visual visit alone does not rule out all hidden defects.',
          nosC3T: '03 — Transparency with the owner',
          nosC3: 'We aim to deal directly with owners and to verify representation when an attorney-in-fact is involved. Before a visit, we inform who will attend and for what purpose. We introduce the potential buyer to the owner and keep respectful, punctual communication.',
          nosC4T: '04 — Visit records and buyer protection',
          nosC4: 'We document visits, the people introduced, the date, the initial price reported, and the steps taken. If a buyer shows a serious intention to buy and needs time to organize travel, complete funds, or arrange payment, we may propose a protection or reservation period to the owner, always subject to acceptance and a written agreement with defined conditions and term.',
          nosC5T: '05 — Clear process and documentation',
          nosC5: 'We explain in understandable terms the stages of buying and selling, the documents usually required, and the steps that correspond to each party. We request complete and up-to-date documentation before moving to decisive stages, to reduce omissions and delays. Final legal and notarial validation corresponds to the competent professionals and authorities.',
          nosC6T: '06 — Follow-up and operation records',
          nosC6: 'We keep records of the buyers presented by CasasCuba, the visits arranged, the conditions communicated, and the agreements reached. When the operation closes, we document the corresponding settlement and the receipt of the agreed fees. The scope and economic terms of our services are explained in advance and set out in writing.',
          nosH2a: 'How we work with people.',
          nosR1T: 'Direct communication', nosR1: 'We are punctual, listen carefully to doubts, and explain each step plainly. We conduct formal visits and introduce ourselves properly, with the information needed for each visit.',
          nosR2T: 'Commercial ethics', nosR2: 'We do not use manipulative advertising or pressure anyone to close a deal. We respect the initial price the owner sets; if we see room for improvement, we share criteria and recommendations without imposing them.',
          nosR3T: 'Responsible presentation', nosR3: 'We prioritize properties that meet minimum standards of condition and functionality. We do not add homes in poor condition to our ordinary listing portfolio.',
          nosR4T: 'Practical advice', nosR4: 'We share our real estate judgment on location, layout, condition, advantages, and areas for improvement. If the owner considers it appropriate, we suggest repairs, painting, or organization to present the home better, always according to their means.',
          nosR5T: 'Open agreements', nosR5: 'We explain point by point the working method set out in the management agreement. We invite clients to ask questions, review the conditions, and clarify any concern before signing.',
          nosR6T: 'Responsibility at each visit', nosR6: 'We coordinate in advance the purpose and participants of each tour. We look after the property, the owner\'s time, and the experience of the potential buyer.',
          nosAviso: '<strong>Scope of our service.</strong> CasasCuba carries out information, coordination, observation, and document review work as agreed. We do not replace specialized technical inspections, official certifications, independent legal advice, or notarial acts. Any protection or reservation period, fees, or operating condition must be accepted in writing by the parties concerned.',
          explorar: 'Explore properties', contactarWa: 'Contact us on WhatsApp',
          nosEquipo: 'Our team', nosEquipoP: 'Rolando and Yanela Rodríguez lead CasasCuba Real Estate and personally take responsibility for the management of every property and every client.',
          nosAgentes: 'Main agents', nosAux: '<strong>Auxiliary agents:</strong> Nadielys and Nayelis.', nosCampo: '<strong>Field agents:</strong> Ronni and Daime.',
          nosContratos: 'Our team works with written contracts with each owner and with each agent.',
          nosLicH2: 'License', nosLic: 'CasasCuba Real Estate holds a <strong>TCP License</strong> to carry out real estate management in Cuba.',
          nosDocsH2: 'Working documents', nosDocsP: 'These are the documents we use with owners and buyers. You may download and review them before a visit or before signing.',
          nosDoc0: 'Main contract with owners (Property management and brokerage recognition agreement)', nosDoc1: 'Annex A: Property verification visit record',
          nosDoc2: 'Annex B: Visit record with buyer client', nosDoc3: 'Annex C: Visit record and closing of sale', nosDoc4: 'Annex D: Commission payment certificate',
          blogMini: 'CasasCuba Real Estate · Real estate information', blogH1: 'Real estate blog',
          blogLead: 'Guides, criteria, and guidance for owners and buyers who want to analyze a property in Cuba with more information and clarity.',
          blogAviso: '<strong>Editorial notice.</strong> The articles are for information only. The applicable regulations, documentation, and terms of each transaction must be checked with professionals and competent authorities before making decisions.' }
  };
  function idioma() { return leer(CLAVE_IDIOMA, 'es') === 'en' ? 'en' : 'es'; }
  // Texto traducido para los scripts de cada página (catálogo, fichas). Reemplaza {n}, {t}… si se pasan.
  window.CC_T = function (k, v) {
    var s = (IDIOMA[idioma()][k] != null ? IDIOMA[idioma()][k] : (IDIOMA.es[k] != null ? IDIOMA.es[k] : k));
    if (v) Object.keys(v).forEach(function (x) { s = s.split('{' + x + '}').join(v[x]); });
    return s;
  };
  window.CC_IDIOMA = idioma;
  function aplicarIdioma(l) {
    var t = IDIOMA[l];
    document.documentElement.lang = l;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n'); if (t[k] != null) el.textContent = t[k];
    });
    // Textos con HTML (negritas, enlaces): se guarda el español original la primera vez para poder volver a él.
    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      if (el.getAttribute('data-es-html') == null) el.setAttribute('data-es-html', el.innerHTML);
      var k = el.getAttribute('data-i18n-html');
      el.innerHTML = (l !== 'es' && t[k] != null) ? t[k] : el.getAttribute('data-es-html');
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      var k = el.getAttribute('data-i18n-ph'); if (t[k] != null) el.setAttribute('placeholder', t[k]);
    });
    document.querySelectorAll('[data-set-idioma]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-set-idioma') === l)); });
    document.dispatchEvent(new CustomEvent('cc-idioma', { detail: l }));
  }

  // ---------- Paneles ----------
  function abrir(id, btn) {
    var p = document.getElementById(id), f = document.getElementById('panel-fondo');
    if (!p) return;
    document.querySelectorAll('.panel').forEach(function (x) { x.hidden = x !== p; });
    p.hidden = false; if (f) f.hidden = false;
    document.querySelectorAll('[data-abre]').forEach(function (b) { b.setAttribute('aria-expanded', String(b === btn)); });
    var primero = p.querySelector('button, a, input'); if (primero) primero.focus();
  }
  function cerrarTodo() {
    document.querySelectorAll('.panel').forEach(function (x) { x.hidden = true; });
    var f = document.getElementById('panel-fondo'); if (f) f.hidden = true;
    document.querySelectorAll('[data-abre]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }

  // ---------- Alertas de precio ----------
  function alertaSubmit(form) {
    var fd = new FormData(form), msg = form.querySelector('.form-aviso');
    var contacto = String(fd.get('contacto') || '').trim();
    if (contacto.length < 5) { msg.textContent = 'Escriba un número válido (mínimo 5 caracteres).'; return; }
    var datos = { precio_min: fd.get('precio_min') || null, precio_max: fd.get('precio_max') || null,
                  moneda: fd.get('moneda') || 'USD', zona: String(fd.get('zona') || '').trim().slice(0, 120) || null };
    var t = IDIOMA[idioma()];
    if (!ENV.supabaseUrl || !ENV.anonKey) { msg.textContent = t.error; return; }
    msg.textContent = '…';
    fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/solicitudes', {
      method: 'POST',
      headers: { apikey: ENV.anonKey, Authorization: 'Bearer ' + ENV.anonKey, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ tipo: 'alerta', nombre: String(fd.get('nombre') || '').trim().slice(0, 120) || null, contacto: contacto, canal: fd.get('canal') || 'whatsapp', datos: datos })
    }).then(function (r) { if (!r.ok) throw new Error(); form.reset(); msg.textContent = t.guardado + (datos.precio_min || datos.precio_max ? ' Rango: ' + (datos.precio_min || '0') + ' – ' + (datos.precio_max || 'sin límite') + ' ' + datos.moneda + '.' : ''); })
      .catch(function () { msg.textContent = t.error; });
  }

  // ---------- Favoritos en la portada ----------
  function pintarFavoritos() {
    var cont = document.getElementById('lista-favoritos');
    if (!cont) return;
    var refs = FAV.lista(), t = IDIOMA[idioma()];
    var cuenta = document.getElementById('cuenta-fav'), vaciar = document.getElementById('vaciar-fav');
    if (cuenta) cuenta.textContent = refs.length ? (refs.length === 1 ? 'Tiene 1 propiedad guardada.' : 'Tiene ' + refs.length + ' propiedades guardadas.') : '';
    if (vaciar) vaciar.hidden = !refs.length;
    if (!refs.length) { cont.innerHTML = '<p class="vacio">' + t.sinFav + '</p>'; return; }
    if (!ENV.supabaseUrl || !ENV.anonKey || !window.CC) { cont.innerHTML = ''; return; }
    var q = 'propiedades?select=referencia,titulo,tipo,precio,moneda,habitaciones,banos,zona,municipio,fotos(path,thumb_path,orden)&referencia=in.(' + refs.map(encodeURIComponent).join(',') + ')';
    fetch(ENV.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/' + q, { headers: { apikey: ENV.anonKey, Authorization: 'Bearer ' + ENV.anonKey } })
      .then(function (r) { return r.json(); })
      .then(function (datos) {
        if (!Array.isArray(datos) || !datos.length) { cont.innerHTML = '<p class="vacio">' + t.sinFav + '</p>'; return; }
        cont.innerHTML = '<div class="grid-fav">' + datos.map(function (p) {
          var f = p.fotos && p.fotos.sort ? p.fotos.slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); })[0] : null;
          var img = f ? '<img src="' + window.CC.fotoUrl(ENV.supabaseUrl, f.thumb_path || f.path) + '" alt="' + window.CC.escapeHtml(p.titulo) + '" loading="lazy" style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:10px">' : '';
          return '<div class="tarjeta-wrap"><a class="tarjeta-prop" href="/p/' + encodeURIComponent(p.referencia) + '">' + img +
            '<div class="tp-cuerpo"><span class="tp-precio">' + window.CC.escapeHtml(window.CC.formatoPrecio(p.precio, p.moneda)) + '</span>' +
            '<h3 class="tp-titulo">' + window.CC.escapeHtml(p.titulo) + '</h3><p class="tp-ubic">' + window.CC.escapeHtml(window.CC.ubicacionCorta(p)) + '</p></div></a>' +
            FAV.botonHtml(p.referencia) + '</div>';
        }).join('') + '</div>';
      }).catch(function () { cont.innerHTML = ''; });
  }

  document.addEventListener('DOMContentLoaded', function () {
    aplicarTema(tema());
    aplicarIdioma(idioma());
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (t.closest && t.closest('#vaciar-fav')) { guardar(CLAVE_FAV, []); pintarFavoritos(); return; }
      var fav = t.closest && t.closest('.fav');
      if (fav) {
        ev.preventDefault(); ev.stopPropagation();
        var on = FAV.alternar(fav.getAttribute('data-ref'));
        fav.setAttribute('aria-pressed', String(on));
        fav.setAttribute('aria-label', on ? 'Quitar de favoritos' : 'Guardar en favoritos');
        pintarFavoritos();
        return;
      }
      var st = t.closest && t.closest('[data-set-tema]');
      if (st) { var v = st.getAttribute('data-set-tema'); guardar(CLAVE_TEMA, v); aplicarTema(v); return; }
      var si = t.closest && t.closest('[data-set-idioma]');
      if (si) { var l = si.getAttribute('data-set-idioma'); guardar(CLAVE_IDIOMA, l); aplicarIdioma(l); return; }
      var ab = t.closest && t.closest('[data-abre]');
      if (ab) { ev.preventDefault(); abrir(ab.getAttribute('data-abre'), ab); return; }
      if (t.closest && t.closest('[data-cerrar]')) { cerrarTodo(); return; }
      if (t.id === 'panel-fondo') cerrarTodo();
    });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrarTodo(); });
    var af = document.getElementById('form-alerta');
    if (af) af.addEventListener('submit', function (ev) { ev.preventDefault(); alertaSubmit(af); });
    var mon = document.getElementById('alerta-moneda');
    if (mon && window.CC) mon.innerHTML = window.CC.MONEDAS.map(function (m) { return '<option>' + m + '</option>'; }).join('');
    var tr = document.getElementById('traducir');
    if (tr) tr.href = 'https://translate.google.com/translate?sl=es&tl=en&u=' + encodeURIComponent(location.href);
    pintarFavoritos();
    bandaFoto();
  });

  // Foto horizontal debajo de la barra superior en cada página (no en la portada, que ya tiene su foto).
  function bandaFoto() {
    if (document.getElementById('portada') || document.querySelector('.banda-foto')) return;
    var cab = document.querySelector('header.cab');
    if (!cab) return;
    var b = document.createElement('div');
    b.className = 'banda-foto';
    b.setAttribute('aria-hidden', 'true');
    b.innerHTML = '<img src="/img/portada-patio-hd.jpg" alt="" width="1290" height="860" decoding="async">';
    cab.insertAdjacentElement('afterend', b);
  }
})();
