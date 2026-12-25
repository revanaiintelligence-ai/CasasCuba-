// Núcleo del blog: convierte artículos (de la base de datos o de las páginas actuales) a HTML.
// Usado por el Worker (src/worker.mjs), el panel (/admin/blog/) y las pruebas. Sin dependencias.
// Formato de cada artículo: { titulo, idioma: 'es'|'en', meta_descripcion, entradilla, portada_path, portada_alt,
//   cuerpo: [{ tipo: 'subtitulo'|'parrafo', texto, imagen_path?, imagen_alt?, pie? }] }
// En el texto, los enlaces van como [texto](url). Solo se aceptan url que empiecen por "/" (no "//") o "https://".

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export function decodificar(s) {
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, g) => {
    if (g[0] === '#') {
      const n = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTIDADES[g] !== undefined ? ENTIDADES[g] : m;
  });
}

export function slugify(titulo) {
  return String(titulo || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 120).replace(/-+$/, '');
}

export function urlSegura(url) {
  const u = String(url || '').trim();
  if (/^https:\/\//.test(u)) return u;
  if (u.startsWith('/') && !u.startsWith('//')) return u;
  return '';
}

// Texto plano con [etiqueta](url) -> HTML seguro.
export function inline(texto) {
  const partes = String(texto || '').split(/(\[[^\]]+\]\((?:[^()]|\([^()]*\))+\))/g);
  return partes.map((p) => {
    const m = /^\[([^\]]+)\]\(((?:[^()]|\([^()]*\))+)\)$/.exec(p);
    if (!m) return escapeHtml(p);
    const href = urlSegura(m[2]);
    return href ? `<a href="${escapeHtml(href)}">${escapeHtml(m[1])}</a>` : escapeHtml(m[1]);
  }).join('');
}

export function urlImagen(base, path) {
  if (!path) return '';
  return String(base || '').replace(/\/+$/, '') + '/storage/v1/object/public/fotos/' + String(path).split('/').map(encodeURIComponent).join('/');
}

// ---------- importación desde las páginas actuales (HTML estático) ----------
function textoDeFragmento(f) {
  let t = f.replace(/<a\s([^>]*)>([\s\S]*?)<\/a>/g, (m, attrs, etiqueta) => {
    const href = /href="([^"]+)"/.exec(attrs);
    const txt = decodificar(etiqueta.replace(/<[^>]+>/g, ''));
    return href ? '[' + txt + '](' + href[1] + ')' : txt;
  });
  t = t.replace(/<[^>]+>/g, '');
  return decodificar(t).replace(/\s+/g, ' ').trim();
}

export function parseArticuloHtml(s) {
  const art = /<article class="articulo">([\s\S]*?)<\/article>/.exec(s);
  if (!art) return null;
  const cuerpo = art[1];
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(cuerpo);
  const lang = /lang-tag">([^<·]+)/.exec(cuerpo);
  const desc = /<meta name="description" content="([^"]*)"/.exec(s);
  const bloques = [];
  const re = /<(h2|p)(\s[^>]*)?>([\s\S]*?)<\/\1>/g;
  const tras = h1 ? cuerpo.slice(h1.index + h1[0].length) : cuerpo;
  let m;
  while ((m = re.exec(tras))) {
    if ((m[2] || '').includes('lang-tag')) continue;
    const texto = textoDeFragmento(m[3]);
    if (texto) bloques.push({ tipo: m[1] === 'h2' ? 'subtitulo' : 'parrafo', texto });
  }
  return {
    titulo: h1 ? textoDeFragmento(h1[1]) : '',
    idioma: lang && /English/.test(lang[1]) ? 'en' : 'es',
    meta_descripcion: desc ? decodificar(desc[1]) : '',
    entradilla: '',
    portada_path: null,
    portada_alt: '',
    cuerpo: bloques
  };
}

// ---------- render ----------
const ETIQUETA_IDIOMA = { es: 'Español', en: 'English' };

export function renderArticulo(a, { base = '' } = {}) {
  const partes = [];
  partes.push(`<article class="articulo"><p class="lang-tag">${ETIQUETA_IDIOMA[a.idioma] || 'Español'} · <a href="/blog/">Blog</a></p>`);
  partes.push(`<h1>${escapeHtml(a.titulo)}</h1>`);
  if (a.portada_path) {
    partes.push(`<figure class="blog-portada"><img src="${escapeHtml(urlImagen(base, a.portada_path))}" alt="${escapeHtml(a.portada_alt || '')}" loading="lazy"></figure>`);
  }
  if (a.entradilla) partes.push(`<p class="lead">${inline(a.entradilla)}</p>`);
  for (const b of a.cuerpo || []) {
    if (b.tipo === 'subtitulo') {
      partes.push(`<h2>${inline(b.texto)}</h2>`);
      continue;
    }
    partes.push(`<p>${inline(b.texto)}</p>`);
    if (b.imagen_path) {
      partes.push(`<figure class="blog-imagen"><img src="${escapeHtml(urlImagen(base, b.imagen_path))}" alt="${escapeHtml(b.imagen_alt || '')}" loading="lazy">${b.pie ? `<figcaption>${escapeHtml(b.pie)}</figcaption>` : ''}</figure>`);
    }
  }
  partes.push('<hr></article>');
  return partes.join('');
}

export function renderItemsIndice(articulos) {
  const grupos = [['es', 'Artículos en español'], ['en', 'Articles in English']];
  return grupos.map(([idioma, titulo]) => {
    const lista = articulos.filter((a) => (a.idioma || 'es') === idioma);
    if (!lista.length) return '';
    return `<h2>${titulo}</h2><ol class="lista-blog">` +
      lista.map((a) => `<li><a href="/blog/${escapeHtml(a.slug)}/">${escapeHtml(a.titulo)}</a></li>`).join('') +
      '</ol>';
  }).join('');
}

// Sustituye la región de listas de la página de índice por las generadas desde la base de datos.
export function inyectarIndice(shell, articulos) {
  const ini = shell.indexOf('<h2>Artículos en español</h2>');
  if (ini < 0) return shell;
  const fin = shell.indexOf('</section>', ini);
  if (fin < 0) return shell;
  return shell.slice(0, ini) + renderItemsIndice(articulos) + shell.slice(fin);
}

// Sustituye el artículo y los metadatos de la plantilla para una página de artículo.
export function inyectarArticulo(shell, a, { base = '', url = '' } = {}) {
  const ini = shell.indexOf('<article class="articulo">');
  const fin = shell.indexOf('</article>', ini);
  if (ini < 0 || fin < 0) return null;
  let out = shell.slice(0, ini) + renderArticulo(a, { base }) + shell.slice(fin + '</article>'.length);
  const titulo = a.titulo + ' | CasasCuba Real Estate';
  const desc = a.meta_descripcion || a.entradilla || '';
  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(titulo)}</title>`);
  out = out.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escapeHtml(desc)}">`);
  out = out.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${escapeHtml(titulo)}">`);
  out = out.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${escapeHtml(desc)}">`);
  if (url) out = out.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${escapeHtml(url)}">`);
  return out;
}

// Comprobaciones antes de publicar: devuelve una lista de avisos (vacía si todo está bien).
export function revisarArticulo(a) {
  const avisos = [];
  if (!a.titulo || a.titulo.trim().length < 3) avisos.push('Falta el título.');
  if (!(a.cuerpo || []).length) avisos.push('El artículo no tiene contenido.');
  if (!a.meta_descripcion && !a.entradilla) avisos.push('Falta una descripción breve para buscadores.');
  (a.cuerpo || []).forEach((b, i) => {
    if (b.imagen_path && !(b.imagen_alt || '').trim()) avisos.push(`La imagen del bloque ${i + 1} no tiene texto alternativo.`);
    if (b.tipo !== 'subtitulo' && b.tipo !== 'parrafo') avisos.push(`El bloque ${i + 1} no es válido.`);
  });
  return avisos;
}
