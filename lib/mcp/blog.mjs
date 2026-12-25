// Herramientas MCP del blog (fase A): listar, ver, crear, editar, poner imagen, vista previa, publicar.
// Los cambios se proponen y se guardan solo con confirmar_cambio. Solo administradores (RLS + is_admin()).
import { slugify, revisarArticulo } from '../../public/js/blog-core.mjs';
import { rest, enc, registrarAuditoria, guardarPropuesta } from './comun.mjs';

const ESTADOS_BLOG = ['borrador', 'publicado', 'retirado'];
const SLUG_RE = /^[a-z0-9-]{3,120}$/;
const IMAGEN_RE = /^blog\/[a-z0-9-]+\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/;
const CAMPOS_TEXTO = ['titulo', 'idioma', 'meta_descripcion', 'entradilla'];
const COLUMNAS = 'slug,titulo,idioma,estado,meta_descripcion,entradilla,portada_path,portada_alt,cuerpo,publicado_at,updated_at';

const BLOQUE_SCHEMA = { type: 'object', additionalProperties: false, required: ['tipo', 'texto'], properties: {
  tipo: { type: 'string', enum: ['parrafo', 'subtitulo'] },
  texto: { type: 'string', maxLength: 4000 },
  imagen_path: { type: 'string', maxLength: 300 },
  imagen_alt: { type: 'string', maxLength: 300 },
  pie: { type: 'string', maxLength: 300 }
} };

export const DEFINICIONES_BLOG = [
  { name: 'listar_blog', description: 'Lista artículos del blog con su estado (borrador, publicado o retirado).',
    inputSchema: { type: 'object', additionalProperties: false, properties: { estado: { type: 'string', enum: ESTADOS_BLOG } } } },
  { name: 'ver_articulo', description: 'Muestra un artículo completo por su dirección (slug).',
    inputSchema: { type: 'object', additionalProperties: false, required: ['slug'], properties: { slug: { type: 'string', maxLength: 120 } } } },
  { name: 'crear_articulo', description: 'Propone un artículo nuevo como borrador. Se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['titulo'], properties: {
      titulo: { type: 'string', minLength: 3, maxLength: 200 },
      idioma: { type: 'string', enum: ['es', 'en'] },
      meta_descripcion: { type: 'string', maxLength: 300 },
      entradilla: { type: 'string', maxLength: 1000 },
      cuerpo: { type: 'array', maxItems: 200, items: BLOQUE_SCHEMA }
    } } },
  { name: 'editar_articulo', description: 'Propone cambios de título, idioma, descripción, entradilla o contenido de un artículo. Muestra antes y después.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['slug'], properties: {
      slug: { type: 'string', maxLength: 120 },
      titulo: { type: 'string', minLength: 3, maxLength: 200 },
      idioma: { type: 'string', enum: ['es', 'en'] },
      meta_descripcion: { type: 'string', maxLength: 300 },
      entradilla: { type: 'string', maxLength: 1000 },
      cuerpo: { type: 'array', maxItems: 200, items: BLOQUE_SCHEMA }
    } } },
  { name: 'poner_imagen_blog', description: 'Propone colocar una imagen ya subida desde el panel después de un párrafo. Requiere texto alternativo.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['slug', 'indice', 'imagen_path', 'imagen_alt'], properties: {
      slug: { type: 'string', maxLength: 120 },
      indice: { type: 'integer', minimum: 0, maximum: 199 },
      imagen_path: { type: 'string', maxLength: 300 },
      imagen_alt: { type: 'string', minLength: 3, maxLength: 300 },
      pie: { type: 'string', maxLength: 300 }
    } } },
  { name: 'vista_previa_blog', description: 'Revisa un artículo antes de publicarlo: avisos, esquema de subtítulos y dirección pública. No cambia nada.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['slug'], properties: { slug: { type: 'string', maxLength: 120 } } } },
  { name: 'publicar_articulo', description: 'Propone publicar, retirar o volver a borrador un artículo. Publicar exige que no queden avisos. Se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['slug', 'accion'], properties: {
      slug: { type: 'string', maxLength: 120 },
      accion: { type: 'string', enum: ['publicar', 'retirar', 'borrador'] }
    } } }
];

function exigirSlug(s) {
  if (!SLUG_RE.test(String(s || ''))) throw new Error('Dirección (slug) no válida.');
  return String(s);
}

async function leerArticulo(env, token, slug, columnas = COLUMNAS) {
  const filas = await rest(env, token, 'articulos?select=' + columnas + '&slug=eq.' + enc(slug) + '&limit=1');
  return filas[0] || null;
}

function limpiarCuerpo(cuerpo) {
  return (cuerpo || []).map((b) => {
    const o = { tipo: b.tipo, texto: String(b.texto || '').trim() };
    if (b.imagen_path) {
      if (!IMAGEN_RE.test(b.imagen_path)) throw new Error('La ruta de la imagen no es válida. Súbala desde el panel.');
      o.imagen_path = b.imagen_path;
      o.imagen_alt = String(b.imagen_alt || '').trim();
      if (b.pie) o.pie = String(b.pie).trim();
    }
    return o;
  });
}

function esquemaSubtitulos(cuerpo) {
  return (cuerpo || []).filter((b) => b.tipo === 'subtitulo').map((b) => b.texto);
}

export async function ejecutarBlog(nombre, args, env, acceso) {
  args = args || {};
  const token = acceso.token;
  switch (nombre) {
    case 'listar_blog': {
      let q = 'articulos?select=slug,titulo,idioma,estado,publicado_at,updated_at&order=updated_at.desc&limit=200';
      if (args.estado) q += '&estado=eq.' + enc(args.estado);
      const filas = await rest(env, token, q);
      return { total: filas.length, articulos: filas };
    }
    case 'ver_articulo': {
      const a = await leerArticulo(env, token, exigirSlug(args.slug));
      if (!a) return { encontrado: false };
      return { encontrado: true, articulo: a, avisos: revisarArticulo(a) };
    }
    case 'crear_articulo': {
      const titulo = String(args.titulo || '').trim();
      const slugBase = slugify(titulo);
      if (!slugBase) throw new Error('El título no permite crear una dirección.');
      let slug = slugBase, n = 2;
      while (await leerArticulo(env, token, slug, 'slug')) slug = slugBase + '-' + n++;
      const fila = {
        slug, titulo, idioma: args.idioma || 'es', estado: 'borrador',
        meta_descripcion: String(args.meta_descripcion || '').trim(), entradilla: String(args.entradilla || '').trim(),
        cuerpo: limpiarCuerpo(args.cuerpo), portada_path: null, portada_alt: ''
      };
      return guardarPropuesta(env, acceso, {
        herramienta: 'crear_articulo', tabla: 'articulos', accion: 'insertar', referencia: slug, campo: 'nuevo_articulo',
        antes: null, despues: fila, aviso: 'Se creará como borrador: no aparece en la web hasta que se publique.'
      });
    }
    case 'editar_articulo': {
      const slug = exigirSlug(args.slug);
      const actual = await leerArticulo(env, token, slug);
      if (!actual) throw new Error('No existe un artículo con esa dirección.');
      const cambios = {};
      for (const k of CAMPOS_TEXTO) if (args[k] !== undefined) cambios[k] = typeof args[k] === 'string' ? args[k].trim() : args[k];
      if (args.cuerpo !== undefined) cambios.cuerpo = limpiarCuerpo(args.cuerpo);
      if (!Object.keys(cambios).length) throw new Error('No hay ningún cambio que proponer.');
      const antes = {}, despues = {};
      for (const k of Object.keys(cambios)) { antes[k] = actual[k] ?? null; despues[k] = cambios[k]; }
      return guardarPropuesta(env, acceso, {
        herramienta: 'editar_articulo', tabla: 'articulos', accion: 'actualizar', clave: slug, referencia: slug,
        campo: Object.keys(cambios).join(', '), antes, despues, valorNuevo: cambios,
        aviso: revisarArticulo({ ...actual, ...cambios }).join(' ') || null
      });
    }
    case 'poner_imagen_blog': {
      const slug = exigirSlug(args.slug);
      const actual = await leerArticulo(env, token, slug);
      if (!actual) throw new Error('No existe un artículo con esa dirección.');
      const cuerpo = actual.cuerpo || [];
      const b = cuerpo[args.indice];
      if (!b) throw new Error('No existe un bloque en esa posición.');
      if (b.tipo !== 'parrafo') throw new Error('La imagen solo puede ir después de un párrafo.');
      const nuevo = limpiarCuerpo([{ ...b, imagen_path: args.imagen_path, imagen_alt: args.imagen_alt, pie: args.pie }])[0];
      const cuerpoNuevo = cuerpo.map((x, i) => (i === args.indice ? nuevo : x));
      const antes = { imagen_path: b.imagen_path ?? null, imagen_alt: b.imagen_alt ?? null, pie: b.pie ?? null };
      return guardarPropuesta(env, acceso, {
        herramienta: 'poner_imagen_blog', tabla: 'articulos', accion: 'actualizar', clave: slug, referencia: slug,
        campo: 'cuerpo (bloque ' + (args.indice + 1) + ')', antes, despues: { imagen_path: nuevo.imagen_path, imagen_alt: nuevo.imagen_alt, pie: nuevo.pie ?? null },
        valorNuevo: { cuerpo: cuerpoNuevo }, verificar: { cuerpo },
      });
    }
    case 'vista_previa_blog': {
      const a = await leerArticulo(env, token, exigirSlug(args.slug));
      if (!a) return { encontrado: false };
      return {
        encontrado: true, estado: a.estado, direccion_publica: '/blog/' + a.slug + '/',
        avisos: revisarArticulo(a), subtitulos: esquemaSubtitulos(a.cuerpo),
        parrafos: (a.cuerpo || []).filter((b) => b.tipo === 'parrafo').length,
        imagenes: (a.cuerpo || []).filter((b) => b.imagen_path).length,
        listo_para_publicar: revisarArticulo(a).length === 0
      };
    }
    case 'publicar_articulo': {
      const slug = exigirSlug(args.slug);
      const actual = await leerArticulo(env, token, slug);
      if (!actual) throw new Error('No existe un artículo con esa dirección.');
      const nuevoEstado = args.accion === 'publicar' ? 'publicado' : (args.accion === 'retirar' ? 'retirado' : 'borrador');
      if (nuevoEstado === 'publicado') {
        const avisos = revisarArticulo(actual);
        if (avisos.length) throw new Error('Antes de publicar hay que resolver: ' + avisos.join(' '));
      }
      const cambios = { estado: nuevoEstado };
      if (nuevoEstado === 'publicado' && !actual.publicado_at) cambios.publicado_at = new Date().toISOString();
      const antes = {}, despues = {};
      for (const k of Object.keys(cambios)) { antes[k] = actual[k] ?? null; despues[k] = cambios[k]; }
      return guardarPropuesta(env, acceso, {
        herramienta: 'publicar_articulo', tabla: 'articulos', accion: 'actualizar', clave: slug, referencia: slug,
        campo: 'estado', antes, despues, valorNuevo: cambios,
        aviso: nuevoEstado === 'publicado' ? 'Al confirmar, el artículo será visible en la web.' : (nuevoEstado === 'retirado' ? 'Al confirmar, dejará de verse en la web.' : null)
      });
    }
    default:
      throw new Error('Herramienta de blog desconocida.');
  }
}

// Aplica una propuesta de artículo ya validada por confirmar_cambio.
export async function confirmarArticulo(p, env, acceso) {
  if (p.accion === 'insertar') {
    const creada = await rest(env, acceso.token, 'articulos?select=slug,estado', { metodo: 'POST', cuerpo: p.despues });
    const fila = creada[0];
    const registrado = await registrarAuditoria(env, acceso.token, { herramienta: p.herramienta, referencia: fila.slug, campo: 'nuevo_articulo', antes: null, despues: p.despues });
    return { guardado: true, slug: fila.slug, estado: fila.estado, registrado };
  }
  const claves = Object.keys(p.valorNuevo);
  const comprobar = p.verificar || p.antes;
  const actual = await leerArticulo(env, acceso.token, p.clave, claves.join(','));
  if (!actual) throw new Error('El artículo ya no existe.');
  const valorActual = {};
  for (const k of Object.keys(comprobar)) valorActual[k] = actual[k] ?? null;
  if (JSON.stringify(valorActual) !== JSON.stringify(comprobar)) {
    throw new Error('El contenido cambió desde la propuesta. Vuelva a proponer el cambio.');
  }
  await rest(env, acceso.token, 'articulos?slug=eq.' + enc(p.clave), { metodo: 'PATCH', cuerpo: { ...p.valorNuevo, updated_at: new Date().toISOString() } });
  const registrado = await registrarAuditoria(env, acceso.token, { herramienta: p.herramienta, referencia: p.clave, campo: p.campo, antes: p.antes, despues: p.despues });
  return { guardado: true, slug: p.clave, campo: p.campo, antes: p.antes, despues: p.despues, registrado };
}
