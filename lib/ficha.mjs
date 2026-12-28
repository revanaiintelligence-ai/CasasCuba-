// Renderizado en el servidor de la ficha pública de cada propiedad.
// Genera HTML completo con SEO, Open Graph, Twitter Cards y datos estructurados Schema.org.
import CC from '../public/js/shared.js';
import { PANEL_AJUSTES } from './panel-ajustes.mjs';

const e = CC.escapeHtml;

const SVG_WA =
  '<svg class="ico" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12.04 2a9.9 9.9 0 0 0-8.5 15l-1.4 5 5.2-1.4A9.9 9.9 0 1 0 12.04 2Zm5.8 14.1c-.25.7-1.4 1.3-1.95 1.35-.5.05-1.1.07-1.8-.12a14 14 0 0 1-4.8-2.65 9 9 0 0 1-2-2.5c-.5-1-.5-1.9.1-2.55.2-.25.45-.3.6-.3h.45c.15 0 .35-.05.55.4l.75 1.8c.05.15.1.3 0 .5l-.3.45c-.15.15-.3.3-.1.6.2.3.85 1.4 1.85 2.25 1.25 1.1 2.3 1.45 2.65 1.6.3.15.5.1.65-.1l.85-1c.2-.25.4-.2.65-.1l1.65.8c.25.1.4.2.5.3.05.15.05.65-.2 1.3Z"/></svg>';

export function parrafos(texto) {
  const t = String(texto || '').trim();
  return t ? `<p class="pre">${e(t)}</p>` : '';
}

function ordenarFotos(fotos) {
  return [...(fotos || [])].sort((a, b) => {
    if (!!b.principal !== !!a.principal) return b.principal ? 1 : -1;
    return (a.orden || 0) - (b.orden || 0);
  });
}

function descripcionMeta(p) {
  const base = CC.recortar(p.descripcion, 150);
  if (base && base.length >= 120) return base;
  const partes = [
    `${CC.TIPOS[p.tipo] || 'Propiedad'} en ${(CC.OPERACIONES[p.operacion] || '').toLowerCase()}`,
    CC.ubicacionLarga(p),
    CC.formatoPrecio(p.precio, p.moneda),
    p.habitaciones != null ? `${p.habitaciones} hab.` : '',
    p.banos != null ? `${p.banos} baños` : ''
  ].filter(Boolean);
  const datos = CC.recortar(partes.join(' · '), 155);
  if (!base) return datos;
  return CC.recortar(`${base}. ${datos}`, 155);
}

const SCHEMA_TIPO = { casa: 'House', apartamento: 'Apartment', penthouse: 'Apartment', finca: 'House' };
const MONEDAS_ISO = ['USD', 'EUR', 'CUP']; // MLC no es una moneda ISO 4217

export function jsonLd({ p, cfg, origin, supabaseUrl }) {
  const url = CC.enlacePropiedad(origin, p.referencia);
  const agencia = cfg.agencia_nombre || CC.CONFIG_POR_DEFECTO.agencia_nombre;
  const fotos = ordenarFotos(p.fotos).map((f) => CC.fotoUrl(supabaseUrl, f.path));

  const disponibilidad =
    p.estado === 'publicado' ? 'https://schema.org/InStock'
    : p.estado === 'reservado' ? 'https://schema.org/LimitedAvailability'
    : 'https://schema.org/SoldOut';

  const amenidades = Object.entries(CC.CARACT_BOOL)
    .filter(([k]) => p[k] === true)
    .map(([, nombre]) => ({ '@type': 'LocationFeatureSpecification', name: nombre, value: true }));

  const adicionales = [];
  if (p.moneda === 'MLC' && p.precio != null) {
    adicionales.push({ '@type': 'PropertyValue', name: 'Precio solicitado', value: CC.formatoPrecio(p.precio, 'MLC') });
  }
  if (p.superficie_terreno != null) {
    adicionales.push({ '@type': 'PropertyValue', name: 'Superficie del terreno (m²)', value: Number(p.superficie_terreno) });
  }
  if (p.verificacion) {
    adicionales.push({ '@type': 'PropertyValue', name: 'Nivel de verificación CasasCuba', value: CC.VERIFICACION[p.verificacion] });
  }

  const about = {
    '@type': SCHEMA_TIPO[p.tipo] || 'Place',
    name: p.titulo,
    address: {
      '@type': 'PostalAddress',
      addressLocality: p.municipio || undefined,
      addressRegion: p.provincia || undefined,
      streetAddress: p.zona || undefined,
      addressCountry: 'CU'
    }
  };
  if (p.habitaciones != null) about.numberOfBedrooms = p.habitaciones;
  if (p.banos != null) about.numberOfBathroomsTotal = p.banos;
  if (p.superficie_construida != null) {
    about.floorSize = { '@type': 'QuantitativeValue', value: Number(p.superficie_construida), unitCode: 'MTK' };
  }
  if (amenidades.length) about.amenityFeature = amenidades;
  if (adicionales.length) about.additionalProperty = adicionales;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    '@id': url + '#listing',
    url,
    name: p.titulo,
    description: descripcionMeta(p),
    identifier: p.referencia,
    inLanguage: 'es',
    datePosted: p.publicada_at || p.created_at || undefined,
    dateModified: p.updated_at || undefined,
    image: fotos.length ? fotos : undefined,
    provider: { '@type': 'RealEstateAgent', name: agencia, url: origin },
    about
  };

  if (p.precio != null && MONEDAS_ISO.includes(p.moneda)) {
    ld.offers = {
      '@type': 'Offer',
      price: Number(p.precio),
      priceCurrency: p.moneda,
      availability: disponibilidad,
      url,
      businessFunction: p.operacion === 'alquiler'
        ? 'http://purl.org/goodrelations/v1#LeaseOut'
        : 'http://purl.org/goodrelations/v1#Sell'
    };
  }
  return ld;
}

export function jsonSeguro(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function cabecera(cfg) {
  const nombre = cfg.agencia_nombre || 'CasasCuba Real Estate';
  return `<header class="cab">
  <div class="contenedor cab-in">
    <a class="marca" href="/" aria-label="${e(nombre)} – inicio">
      <img class="logo" src="/img/logo.png" alt="" width="106" height="52" onload="this.parentNode.classList.add('con-logo')" onerror="this.remove()">
      <span class="marca-texto">CasasCuba <em>Real Estate</em></span>
    </a>
    <nav class="cab-nav" aria-label="Principal"><a href="/">Catálogo</a></nav>
    <button class="btn btn-sec btn-peq" type="button" data-abre="ajustes" aria-expanded="false" aria-controls="ajustes">Idioma y ajustes</button>
  </div>
</header>`;
}

function pie(cfg) {
  const nombre = cfg.agencia_nombre || 'CasasCuba Real Estate';
  return `<footer class="pie"><div class="contenedor">
  <p><strong>${e(nombre)}</strong> · ${e(cfg.eslogan || '')}</p>
  <p class="peq"><a href="/">Ver todo el catálogo</a></p>
</div></footer>`;
}

export function renderNoEncontrada({ cfg = CC.CONFIG_POR_DEFECTO, origin = '' } = {}) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" type="image/png" href="/img/icono-192.png"><script src="/js/pwa.js" defer></script>
<title>Propiedad no disponible | ${e(cfg.agencia_nombre || 'CasasCuba Real Estate')}</title>
<meta name="robots" content="noindex, follow"><meta name="theme-color" content="#0b0b0b">
<link rel="stylesheet" href="/css/app.css"></head>
<body>${cabecera(cfg)}
<main class="contenedor vacio-pagina">
  <h1>Esta propiedad no está disponible</h1>
  <p>Puede que el enlace sea incorrecto o que la propiedad haya sido retirada del catálogo.</p>
  <p><a class="btn" href="/">Ver propiedades disponibles</a></p>
</main>${pie(cfg)}${PANEL_AJUSTES}<script src="/config.js"></script><script src="/js/preferencias.js" defer></script></body></html>`;
}

// Separa el "Criterio inmobiliario CasasCuba" (familiar y comercial) del resto de la descripción.
export function separarCriterio(texto) {
  const t = String(texto || '');
  const ini = t.indexOf('CRITERIO INMOBILIARIO CASASCUBA');
  if (ini < 0) return { resto: t, familiar: null, comercial: null };
  const finBruto = t.indexOf('\n---', ini);
  const fin = finBruto > ini ? finBruto : t.length;
  const bloque = t.slice(ini, fin);
  const ri = bloque.indexOf('CRITERIO RESIDENCIAL');
  const ci = bloque.indexOf('CRITERIO COMERCIAL');
  let familiar = null, comercial = null;
  if (ri >= 0) familiar = bloque.slice(ri, ci > ri ? ci : undefined).replace(/^CRITERIO RESIDENCIAL/, '').replace(/✅/g, '').trim();
  if (ci >= 0) comercial = bloque.slice(ci).replace(/^CRITERIO COMERCIAL/, '').replace(/✅/g, '').replace(/\n\s*UNA PROPIEDAD[\s\S]*$/, '').trim();
  if (!familiar && !comercial) return { resto: t, familiar: null, comercial: null };
  const resto = (t.slice(0, ini) + t.slice(fin)).replace(/\n{3,}/g, '\n\n').trim();
  return { resto, familiar: familiar || null, comercial: comercial || null };
}

// Mapa con círculo aproximado y lugares cercanos. Solo usa el punto aproximado (lat_aprox/lng_aprox).
function bloqueMapa(p) {
  const la = Number(p.lat_aprox), lo = Number(p.lng_aprox);
  if (p.lat_aprox == null || p.lng_aprox == null || !Number.isFinite(la) || !Number.isFinite(lo)) return '';
  return `<section class="bloque mapa-ficha"><h2>Zona y lugares cercanos</h2><p class="peq">El círculo marca una zona aproximada de 300 m. La dirección exacta se confirma por WhatsApp.</p><div id="mapa-ficha" class="mapa-cont" data-lat="${la}" data-lng="${lo}" role="img" aria-label="Mapa aproximado de la zona"></div><div id="cercanos" class="cercanos"><p class="peq">Buscando lugares cercanos…</p></div><script src="/js/mapa-ficha.js" defer></script></section>`;
}

// Criterios comerciales y familiares (públicos desde la versión con redes).
function bloqueCriterios(p) {
  const com = String(p.criterios_comerciales || '').trim(), fam = String(p.criterios_familiares || '').trim();
  if (!com && !fam) return '';
  return `<section class="bloque criterios-publicos"><h2>Criterios de la propiedad</h2><div class="criterios">${com ? `<article class="crit"><h3>Criterio comercial</h3>${parrafos(com)}</article>` : ''}${fam ? `<article class="crit"><h3>Criterio familiar</h3>${parrafos(fam)}</article>` : ''}</div></section>`;
}

// Renders ilustrativos por criterio: siempre con la leyenda de recreación.
function bloqueRenders(p, supabaseUrl) {
  const items = [['Criterio comercial', p.render_comercial_path], ['Criterio familiar', p.render_familiar_path]].filter((x) => x[1]);
  if (!items.length) return '';
  return `<section class="bloque renders-ficha"><h2>Recreaciones ilustrativas</h2><p class="peq">Recreación ilustrativa: no es una fotografía real de la propiedad.</p><div class="renders-grid">${items.map(([t, ruta]) => `<figure><img src="${e(CC.fotoUrl(supabaseUrl, ruta))}" alt="Recreación ilustrativa, ${e(t)}, ${e(p.titulo)}" loading="lazy" decoding="async"><figcaption>${e(t)} · Recreación ilustrativa</figcaption></figure>`).join('')}</div></section>`;
}

function seccionCriterioYDescripcion(texto, seccionTexto) {
  const { resto, familiar, comercial } = separarCriterio(texto);
  const tarjetas = [
    familiar ? `<article class="crit"><h3>Criterio familiar</h3>${parrafos(familiar)}</article>` : '',
    comercial ? `<article class="crit"><h3>Criterio comercial</h3>${parrafos(comercial)}</article>` : ''
  ].join('');
  const criterio = tarjetas ? `<section class="bloque criterio-app"><h2>Criterio inmobiliario CasasCuba</h2><div class="criterios">${tarjetas}</div></section>` : '';
  return criterio + seccionTexto('Descripción', resto);
}

// Casas en alquiler del mismo municipio (solo propiedades publicadas).
function bloqueAlquileres(lista, origin, supabaseUrl) {
  if (!lista || !lista.length) return '';
  const tarjetas = lista.map((a) => {
    const f = ordenarFotos(a.fotos)[0];
    const img = f ? `<img src="${e(CC.fotoUrl(supabaseUrl, f.thumb_path || f.path))}" alt="" loading="lazy" width="320" height="200">` : '';
    const sitio = [a.zona, a.municipio].filter(Boolean).join(' · ');
    return `<li class="alq-item"><a href="${e(CC.enlacePropiedad(origin, a.referencia))}">${img}<strong>${e(a.titulo)}</strong><span>${e(CC.formatoPrecio(a.precio, a.moneda))}${sitio ? ' · ' + e(sitio) : ''}</span></a></li>`;
  }).join('');
  return `<section class="bloque alquileres"><h2>Casas en alquiler en ${e(lista[0].municipio)}</h2><ul class="alq-lista">${tarjetas}</ul></section>`;
}

export function renderFicha({ p, cfg, origin, supabaseUrl, print = false, alquileres = [] }) {
  cfg = { ...CC.CONFIG_POR_DEFECTO, ...(cfg || {}) };
  const agencia = cfg.agencia_nombre;
  const url = CC.enlacePropiedad(origin, p.referencia);
  const fotos = ordenarFotos(p.fotos);
  const fotosJs = fotos.map((f, i) => ({
    src: CC.fotoUrl(supabaseUrl, f.path),
    thumb: CC.fotoUrl(supabaseUrl, f.thumb_path || f.path),
    alt: f.alt || `${p.titulo} – fotografía ${i + 1}`
  }));
  const principal = fotosJs[0];

  const precioTxt = CC.formatoPrecio(p.precio, p.moneda);
  const ubicLarga = CC.ubicacionLarga(p);
  const tipoTxt = CC.TIPOS[p.tipo] || 'Propiedad';
  const opTxt = CC.OPERACIONES[p.operacion] || '';
  const seoTitulo = CC.recortar(`${p.titulo} · ${p.referencia}`, 45) + ` | ${agencia}`;
  const desc = descripcionMeta(p);
  const ogDesc = CC.recortar(`${precioTxt} · ${ubicLarga}. ${desc}`, 200);

  const numero = CC.numeroDeContacto(p, cfg, null);
  const mensaje = CC.mensajeWhatsApp(p, cfg.mensaje_whatsapp, url);
  const wa = CC.waLink(numero, mensaje);
  const repNombre = p.representante && p.representante.nombre ? p.representante.nombre : '';

  const textoCompartir = `${p.titulo} – ${precioTxt} – ${CC.ubicacionCorta(p)} · ${agencia}`;
  // Enlaces de redes desde la configuración general; solo se usan si son de la red correspondiente.
  const enlaceRed = (v, re) => (typeof v === 'string' && re.test(v) ? v : '');
  const canalWa = enlaceRed(cfg.whatsapp_canal, /^https:\/\/(chat\.)?whatsapp\.com\//);
  const instagram = enlaceRed(cfg.instagram, /^https:\/\/(www\.)?instagram\.com\//);
  // Textos para redes: uno por canal, con los criterios públicos de la propiedad.
  const limpio = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const critCom = limpio(p.criterios_comerciales), critFam = limpio(p.criterios_familiares);
  const lineaTitulo = `${p.titulo} (${p.referencia}) – ${precioTxt} – ${CC.ubicacionCorta(p)}`;
  const textosRedes = {
    canal: [lineaTitulo, critCom, url].filter(Boolean).join('\n'),
    instagram: [lineaTitulo, critFam, url, '#CasasCuba #Cuba #BienesRaices'].filter(Boolean).join('\n'),
    revolico: [`${p.titulo} – ${p.referencia}`, `Precio: ${precioTxt}`, `Ubicación: ${ubicLarga}`, critCom && `Criterio comercial: ${critCom}`, critFam && `Criterio familiar: ${critFam}`, `Más información y fotos: ${url}`].filter(Boolean).join('\n')
  };
  const compartir = {
    wa: 'https://wa.me/?text=' + encodeURIComponent(`${textoCompartir}\n${url}`),
    fb: 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url),
    tg: 'https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(textoCompartir),
    mail: 'mailto:?subject=' + encodeURIComponent(`${p.titulo} – ${agencia}`) + '&body=' + encodeURIComponent(`${textoCompartir}\n${url}`)
  };

  const noDisponible = p.estado === 'vendido' || p.estado === 'alquilado';
  const robots = noDisponible ? 'noindex, follow' : 'index, follow, max-image-preview:large';
  const banner =
    p.estado === 'reservado' ? '<p class="aviso aviso-res" role="status">Propiedad reservada. Consulta si sigue disponible.</p>'
    : p.estado === 'vendido' ? '<p class="aviso aviso-ven" role="status">Esta propiedad ya fue vendida.</p>'
    : p.estado === 'alquilado' ? '<p class="aviso aviso-ven" role="status">Esta propiedad ya fue alquilada.</p>'
    : '';

  // --- Datos principales ---
  const datos = [
    ['Tipo', tipoTxt], ['Operación', opTxt],
    p.habitaciones != null ? ['Habitaciones', p.habitaciones] : null,
    p.banos != null ? ['Baños', p.banos] : null,
    p.superficie_construida != null ? ['Superficie construida', CC.formatoNumero(p.superficie_construida) + ' m²'] : null,
    p.superficie_terreno != null ? ['Superficie del terreno', CC.formatoNumero(p.superficie_terreno) + ' m²'] : null,
    p.plantas != null ? ['Plantas', p.plantas] : null,
    p.tipo === 'biplanta' && p.biplanta_nivel ? ['Nivel', CC.BIPLANTA_NIVEL[p.biplanta_nivel] || p.biplanta_nivel] : null,
    p.anio_construccion != null && p.anio_construccion_tipo !== 'desconocido'
      ? ['Año de construcción', (p.anio_construccion_tipo === 'aproximado' ? 'Aprox. ' : '') + p.anio_construccion] : null,
    p.anio_remodelacion != null ? ['Última remodelación', p.anio_remodelacion] : null,
    p.estilo_arquitectonico ? ['Estilo', p.estilo_arquitectonico] : null,
    p.calidad_constructiva ? ['Calidad constructiva', CC.CALIDAD[p.calidad_constructiva] || p.calidad_constructiva] : null,
    p.estado_conservacion ? ['Estado de conservación', p.estado_conservacion] : null,
    p.tipo === 'edificio' && p.destino_edificio ? ['Destino', CC.DESTINO_EDIFICIO[p.destino_edificio] || p.destino_edificio] : null,
    p.tipo === 'edificio' && p.unidades_edificio != null ? ['Unidades', p.unidades_edificio] : null,
    ['Referencia', p.referencia]
  ].filter(Boolean)
    .map(([k, v]) => `<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('');

  // --- Características ---
  const caract = [];
  Object.entries(CC.CARACT_BOOL).forEach(([k, nombre]) => { if (p[k] === true) caract.push(`<li>${e(nombre)}</li>`); });
  Object.entries(CC.CARACT_TEXTO).forEach(([k, nombre]) => {
    if (p[k] && String(p[k]).trim()) caract.push(`<li><span>${e(nombre)}:</span> ${e(p[k])}</li>`);
  });
  (p.otras_caracteristicas || []).forEach((x) => { if (String(x).trim()) caract.push(`<li>${e(x)}</li>`); });

  // --- Galería ---
  const galeria = fotosJs.length
    ? `<section class="galeria" aria-label="Fotografías de la propiedad">
  <button type="button" class="g-main" data-i="0" aria-label="Ampliar fotografía principal">
    <img src="${e(principal.src)}" alt="${e(principal.alt)}" fetchpriority="high" decoding="async">
    ${fotosJs.length > 1 ? `<span class="g-cuenta">${fotosJs.length} fotos</span>` : ''}
  </button>
  ${fotosJs.length > 1 ? `<div class="g-thumbs">${fotosJs.map((f, i) =>
    `<button type="button" class="g-th" data-i="${i}" aria-label="Ver fotografía ${i + 1}"><img src="${e(f.thumb)}" alt="${e(f.alt)}" loading="lazy" decoding="async"></button>`
  ).join('')}</div>` : ''}
</section>`
    : `<section class="galeria"><div class="g-sin">Fotografías próximamente</div></section>`;

  const enlacesExt = (p.enlaces_fotos || []).map(CC.urlSegura).filter(Boolean);
  const enlacesVideo = (p.enlaces_videos || []).map(CC.urlSegura).filter(Boolean);

  const verif = p.verificacion
    ? `<p class="sello" title="Nivel de verificación CasasCuba"><span class="sello-n">Nivel ${p.verificacion}</span> ${e(CC.VERIFICACION[p.verificacion])}</p>`
    : `<p class="sello sello-no">Sin nivel de verificación asignado todavía</p>`;

  const seccionTexto = (titulo, texto) => texto && String(texto).trim()
    ? `<section class="bloque"><h2>${e(titulo)}</h2>${parrafos(texto)}</section>` : '';
  // Versión en inglés: solo si está marcada como revisada; si no, se muestra el español con aviso.
  const REV = p.traduccion_revisada === true;
  const tieneEn = (c) => REV && String(p[c + '_en'] || '').trim() !== '';
  const enVer = (c) => (tieneEn(c) ? p[c + '_en'] : p[c]);
  const avisoEn = (c) => (!tieneEn(c) && String(p[c] || '').trim() ? '<p class="peq aviso-trad">This section is not yet reviewed in English; it is shown in Spanish.</p>' : '');
  const seccionBi = (tEs, tEn, campo) => {
    const es = String(p[campo] || '').trim(); if (!es) return '';
    const en = String(enVer(campo) || '').trim();
    return `<div data-lang="es">${seccionTexto(tEs, es)}</div><div data-lang="en"><section class="bloque"><h2>${e(tEn)}</h2>${parrafos(en)}${avisoEn(campo)}</section></div>`;
  };

  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(seoTitulo)}</title>
<meta name="description" content="${e(desc)}">
<meta name="robots" content="${robots}">
<link rel="canonical" href="${e(url)}">
<meta name="theme-color" content="#0b0b0b">
<link rel="icon" type="image/png" href="/img/icono-192.png">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(agencia)}">
<meta property="og:locale" content="es_LA">
<meta property="og:title" content="${e(CC.recortar(p.titulo, 90))}">
<meta property="og:description" content="${e(ogDesc)}">
<meta property="og:url" content="${e(url)}">
<meta property="og:image" content="${e(principal ? principal.src : origin + '/img/og-inicio.jpg')}">
<meta property="og:image:alt" content="${e(principal ? principal.alt : agencia)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${e(CC.recortar(p.titulo, 70))}">
<meta name="twitter:description" content="${e(ogDesc)}">
<meta name="twitter:image" content="${e(principal ? principal.src : origin + '/img/og-inicio.jpg')}">
<link rel="stylesheet" href="/css/app.css">
<script type="application/ld+json">${jsonSeguro(jsonLd({ p, cfg, origin, supabaseUrl }))}</script>
</head>
<body class="ficha-pagina${print ? ' imprimir' : ''}">
${cabecera(cfg)}
<main class="contenedor">
<article class="ficha" itemscope itemtype="https://schema.org/RealEstateListing">
  ${banner}
  ${galeria}
  ${bloqueRenders(p, supabaseUrl)}
  <div class="ficha-cols">
    <div class="ficha-prin">
      <p class="mini">${e(tipoTxt)} en ${e(opTxt.toLowerCase())} · Ref. ${e(p.referencia)}</p>
      <h1 itemprop="name"><span data-lang="es">${e(p.titulo)}</span><span data-lang="en">${e(enVer('titulo'))}</span></h1>
      <p class="ubic">${e(ubicLarga)}</p>
      <p class="precio-grande">${e(precioTxt)}${p.negociable ? ' <span class="negoc">Negociable</span>' : ''}</p>
      ${numero ? `<p class="wa-arriba"><a class="btn btn-wa" href="${e(wa)}" target="_blank" rel="noopener">${SVG_WA} Consultar por WhatsApp</a></p>` : ''}
      ${p.negociable && p.condiciones_negociacion ? `<p class="nota"><span data-lang="es">${e(p.condiciones_negociacion)}</span><span data-lang="en">${e(enVer('condiciones_negociacion'))}</span></p>` : ''}
      ${verif}
      <dl class="datos">${datos}</dl>
      <div data-lang="es">${seccionCriterioYDescripcion(p.descripcion, seccionTexto)}</div>
      <div data-lang="en">${seccionCriterioYDescripcion(enVer('descripcion'), seccionTexto)}</div>
      ${bloqueCriterios(p)}
      ${seccionBi('Características principales', 'Main features', 'caracteristicas_principales')}
      ${caract.length ? `<section class="bloque"><h2>Características</h2><ul class="lista-car">${caract.join('')}</ul></section>` : ''}
      ${seccionBi('Ventajas de la ubicación', 'Location advantages', 'ventajas_ubicacion')}
      ${bloqueMapa(p)}
      ${bloqueAlquileres(alquileres, origin, supabaseUrl)}
      ${(p.direccion || p.referencias_localizacion) ? `<section class="bloque"><h2>Ubicación</h2>${parrafos([p.direccion, p.referencias_localizacion].filter(Boolean).join('\n'))}</section>` : ''}
      ${seccionBi('Condiciones particulares', 'Special conditions', 'condiciones_particulares')}
      ${seccionBi('Observaciones', 'Notes', 'observaciones')}
      ${enlacesVideo.length ? `<section class="bloque"><h2>Videos</h2><ul class="lista-enl">${enlacesVideo.map((u, i) =>
        `<li><a href="${e(u)}" target="_blank" rel="noopener nofollow">Ver video${enlacesVideo.length > 1 ? ' ' + (i + 1) : ''}</a></li>`).join('')}</ul></section>` : ''}
      ${enlacesExt.length ? `<section class="bloque"><h2>Más fotografías</h2><ul class="lista-enl">${enlacesExt.map((u, i) =>
        `<li><a href="${e(u)}" target="_blank" rel="noopener nofollow">Carpeta de fotografías ${enlacesExt.length > 1 ? i + 1 : ''}</a></li>`).join('')}</ul></section>` : ''}
    </div>
    <aside class="ficha-lat" aria-label="Contacto">
      <div class="tarjeta contacto">
        <p class="mini">Consulta esta propiedad</p>
        ${repNombre ? `<p class="rep">Atiende: <strong>${e(repNombre)}</strong></p>` : ''}
        ${numero ? `<a class="btn btn-wa" href="${e(wa)}" target="_blank" rel="noopener">${SVG_WA} Consultar por WhatsApp</a>` : ''}
        ${cfg.email ? `<p class="peq"><a href="mailto:${e(cfg.email)}">${e(cfg.email)}</a></p>` : ''}
        <p class="peq">Referencia <strong>${e(p.referencia)}</strong>. Indícala al escribir.</p>
      </div>
      <div class="tarjeta compartir">
        <p class="mini">Compartir propiedad</p>
        <div class="comp-btns">
          <button type="button" class="btn btn-sec" id="b-copiar" data-url="${e(url)}">Copiar enlace</button>
          <button type="button" class="btn btn-sec" id="b-compartir" hidden>Compartir…</button>
          <a class="btn btn-sec" href="${e('https://translate.google.com/translate?sl=es&tl=en&u=' + encodeURIComponent(url))}" target="_blank" rel="noopener">Traducir al inglés (automático)</a>
          <button type="button" class="btn btn-sec" id="b-fav" data-ref="${e(p.referencia)}" aria-pressed="false">Guardar en favoritos</button>
          <a class="btn btn-sec" href="${e(compartir.wa)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
          <a class="btn btn-sec" href="${e(compartir.fb)}" target="_blank" rel="noopener">Facebook</a>
          ${canalWa ? `<a class="btn btn-sec" href="${e(canalWa)}" target="_blank" rel="noopener">Canal de WhatsApp</a>` : ''}
          ${instagram ? `<a class="btn btn-sec" href="${e(instagram)}" target="_blank" rel="noopener">Instagram</a>` : ''}
          <button type="button" class="btn btn-sec b-redes" data-texto="${e(textosRedes.canal)}">Texto para canal de WhatsApp</button>
          <button type="button" class="btn btn-sec b-redes" data-texto="${e(textosRedes.instagram)}">Texto para Instagram</button>
          <button type="button" class="btn btn-sec b-redes" data-texto="${e(textosRedes.revolico)}">Texto para Revolico</button>
          <a class="btn btn-sec" href="${e(compartir.tg)}" target="_blank" rel="noopener">Telegram</a>
          <a class="btn btn-sec" href="${e(compartir.mail)}">Correo</a>
        </div>
        <p class="peq enlace-corto" id="enlace-txt">${e(url)}</p>
      </div>
    </aside>
  </div>
</article>
</main>
${pie(cfg)}
${numero ? `<div class="barra-contacto"><div><span class="mini">${e(p.referencia)}</span><strong>${e(precioTxt)}</strong></div><a class="btn btn-wa" href="${e(wa)}" target="_blank" rel="noopener">${SVG_WA} WhatsApp</a></div>` : ''}

<div class="lightbox" id="lb" hidden role="dialog" aria-modal="true" aria-label="Galería de fotografías">
  <button type="button" class="lb-x" id="lb-x" aria-label="Cerrar">×</button>
  <button type="button" class="lb-n lb-prev" id="lb-prev" aria-label="Anterior">‹</button>
  <img id="lb-img" alt="">
  <button type="button" class="lb-n lb-next" id="lb-next" aria-label="Siguiente">›</button>
  <p class="lb-c" id="lb-c"></p>
</div>
<script>
(function () {
  var FOTOS = ${jsonSeguro(fotosJs)};
  var lb = document.getElementById('lb'), img = document.getElementById('lb-img'), cnt = document.getElementById('lb-c');
  var idx = 0, tx = null;
  function show(i) {
    if (!FOTOS.length) return;
    idx = (i + FOTOS.length) % FOTOS.length;
    img.src = FOTOS[idx].src; img.alt = FOTOS[idx].alt;
    cnt.textContent = (idx + 1) + ' / ' + FOTOS.length;
  }
  function open(i) { show(i); lb.hidden = false; document.body.classList.add('lb-abierto'); document.getElementById('lb-x').focus(); }
  function close() { lb.hidden = true; document.body.classList.remove('lb-abierto'); }
  document.querySelectorAll('[data-i]').forEach(function (b) {
    b.addEventListener('click', function () { open(parseInt(b.getAttribute('data-i'), 10) || 0); });
  });
  document.getElementById('lb-x').onclick = close;
  document.getElementById('lb-prev').onclick = function () { show(idx - 1); };
  document.getElementById('lb-next').onclick = function () { show(idx + 1); };
  lb.addEventListener('click', function (ev) { if (ev.target === lb) close(); });
  document.addEventListener('keydown', function (ev) {
    if (lb.hidden) return;
    if (ev.key === 'Escape') close();
    if (ev.key === 'ArrowLeft') show(idx - 1);
    if (ev.key === 'ArrowRight') show(idx + 1);
  });
  lb.addEventListener('touchstart', function (ev) { tx = ev.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (ev) {
    if (tx == null) return;
    var dx = ev.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
  });

  var copiar = document.getElementById('b-copiar');
  function copiarTexto(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (ok, fail) {
      var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? ok() : fail(); } catch (e) { fail(e); }
      document.body.removeChild(ta);
    });
  }
  copiar.addEventListener('click', function () {
    copiarTexto(copiar.getAttribute('data-url')).then(function () {
      copiar.textContent = 'Enlace copiado'; setTimeout(function () { copiar.textContent = 'Copiar enlace'; }, 2000);
    }, function () { copiar.textContent = 'Copia el enlace de abajo'; });
  });
  document.querySelectorAll('.b-redes').forEach(function (b) {
    var etiqueta = b.textContent;
    b.addEventListener('click', function () {
      copiarTexto(b.getAttribute('data-texto')).then(function () {
        b.textContent = 'Texto copiado'; setTimeout(function () { b.textContent = etiqueta; }, 2000);
      }, function () { b.textContent = 'No se pudo copiar'; });
    });
  });
  var fav = document.getElementById('b-fav');
  if (fav) {
    var clave = 'cc-favoritos';
    var lista = []; try { lista = JSON.parse(localStorage.getItem(clave)) || []; } catch (e) {}
    var ref = fav.getAttribute('data-ref');
    var pintarFav = function () { var on = lista.indexOf(ref) > -1; fav.setAttribute('aria-pressed', String(on)); fav.textContent = on ? 'Quitar de favoritos' : 'Guardar en favoritos'; };
    pintarFav();
    fav.addEventListener('click', function () {
      var i = lista.indexOf(ref);
      if (i > -1) lista.splice(i, 1); else lista.unshift(ref);
      try { localStorage.setItem(clave, JSON.stringify(lista.slice(0, 200))); } catch (e) {}
      pintarFav();
    });
  }
  var comp = document.getElementById('b-compartir');
  if (navigator.share) {
    comp.hidden = false;
    comp.addEventListener('click', function () {
      navigator.share({ title: document.title, text: ${jsonSeguro(textoCompartir)}, url: copiar.getAttribute('data-url') }).catch(function () {});
    });
  }
  ${print ? "window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 600); });" : ''}
})();
</script>
${PANEL_AJUSTES}<script src="/config.js"></script><script src="/js/preferencias.js" defer></script>
</body>
</html>`;
  return html;
}
