import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejecutar } from '../lib/mcp/herramientas.mjs';

const SB = 'https://proyecto.supabase.co';
const ENV = { SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test', OAUTH_KV: null };
const ACCESO = { token: 'a'.repeat(40), userId: 'u-1' };

class KVMem { constructor() { this.m = new Map(); } async get(k, t) { if (!this.m.has(k)) return null; const v = this.m.get(k); return t === 'json' ? JSON.parse(v) : v; } async put(k, v) { this.m.set(k, String(v)); } async delete(k) { this.m.delete(k); } }

// Supabase simulado para la tabla articulos.
function crearDb(filas = []) {
  const db = { filas: structuredClone(filas), llamadas: [] };
  db.fetch = async (url, opts = {}) => {
    const u = new URL(String(url));
    db.llamadas.push({ url: u.pathname + u.search, metodo: opts.method || 'GET', cuerpo: opts.body });
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (u.pathname.endsWith('/rest/v1/mcp_auditoria')) return json([{ id: 1 }], 201);
    if (u.pathname.endsWith('/rest/v1/articulos')) {
      const m = opts.method || 'GET';
      if (m === 'POST') { const f = { ...JSON.parse(opts.body), estado: JSON.parse(opts.body).estado || 'borrador' }; db.filas.push(f); return json([{ slug: f.slug, estado: f.estado }], 201); }
      if (m === 'PATCH') { const slug = u.searchParams.get('slug').replace('eq.', ''); const f = db.filas.find((x) => x.slug === slug); if (f) Object.assign(f, JSON.parse(opts.body)); return json([], 200); }
      let res = db.filas.slice();
      for (const [k, v] of u.searchParams) {
        if (k === 'slug' && v.startsWith('eq.')) res = res.filter((x) => x.slug === v.slice(3));
        if (k === 'estado' && v.startsWith('eq.')) res = res.filter((x) => x.estado === v.slice(3));
      }
      return json(res.slice(0, 1).length && u.searchParams.get('limit') === '1' ? res.slice(0, 1) : res);
    }
    return json([], 404);
  };
  return db;
}

async function conDb(db, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = db.fetch;
  try { return await fn(); } finally { globalThis.fetch = original; }
}

const BLOQUES = [
  { tipo: 'parrafo', texto: 'Primer párrafo con información útil para el lector y su decisión de compra.' },
  { tipo: 'subtitulo', texto: 'Un subtítulo' },
  { tipo: 'parrafo', texto: 'Segundo párrafo con más detalle, enlace a [el catálogo](/catalogo/) incluido.' }
];

function nuevoArticulo(extra = {}) {
  return { slug: 'casa-en-miramar', titulo: 'Casa en Miramar', idioma: 'es', estado: 'borrador', meta_descripcion: 'Descripción breve', entradilla: '', portada_path: null, portada_alt: '', cuerpo: BLOQUES, publicado_at: null, updated_at: '2026-12-25', ...extra };
}

test('crear_articulo propone un borrador con dirección generada y no escribe', async () => {
  const kv = new KVMem();
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('crear_articulo', { titulo: 'Casa en Miramar: qué mirar', cuerpo: BLOQUES }, { ...ENV, OAUTH_KV: kv }, ACCESO);
    assert.equal(r.cambio.despues.slug, 'casa-en-miramar-que-mirar');
    assert.equal(r.cambio.despues.estado, 'borrador');
    assert.equal(db.filas.length, 0);
    assert.ok(!db.llamadas.some((c) => c.metodo === 'POST'));
  });
});

test('crear_articulo: si la dirección existe se añade un número', async () => {
  const kv = new KVMem();
  const db = crearDb([nuevoArticulo()]);
  await conDb(db, async () => {
    const r = await ejecutar('crear_articulo', { titulo: 'Casa en Miramar' }, { ...ENV, OAUTH_KV: kv }, ACCESO);
    assert.equal(r.cambio.despues.slug, 'casa-en-miramar-2');
  });
});

test('editar_articulo muestra antes y después y confirmar aplica con auditoría', async () => {
  const kv = new KVMem();
  const db = crearDb([nuevoArticulo()]);
  await conDb(db, async () => {
    const env = { ...ENV, OAUTH_KV: kv };
    const prop = await ejecutar('editar_articulo', { slug: 'casa-en-miramar', titulo: 'Casa en Miramar (actualizado)' }, env, ACCESO);
    assert.equal(prop.cambio.antes.titulo, 'Casa en Miramar');
    assert.equal(prop.cambio.despues.titulo, 'Casa en Miramar (actualizado)');
    assert.equal(db.filas[0].titulo, 'Casa en Miramar');
    const conf = await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    assert.equal(conf.guardado, true);
    assert.equal(db.filas[0].titulo, 'Casa en Miramar (actualizado)');
    assert.equal(conf.registrado, true);
    // no se puede volver a confirmar
    await assert.rejects(ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO));
  });
});

test('publicar_articulo no deja publicar si quedan avisos', async () => {
  const kv = new KVMem();
  const db = crearDb([nuevoArticulo({ cuerpo: [] })]);
  await conDb(db, async () => {
    await assert.rejects(ejecutar('publicar_articulo', { slug: 'casa-en-miramar', accion: 'publicar' }, { ...ENV, OAUTH_KV: kv }, ACCESO), /Antes de publicar/);
  });
});

test('publicar_articulo con todo listo propone publicar y confirmar lo hace visible', async () => {
  const kv = new KVMem();
  const db = crearDb([nuevoArticulo()]);
  await conDb(db, async () => {
    const env = { ...ENV, OAUTH_KV: kv };
    const prop = await ejecutar('publicar_articulo', { slug: 'casa-en-miramar', accion: 'publicar' }, env, ACCESO);
    assert.equal(prop.cambio.antes.estado, 'borrador');
    assert.equal(prop.cambio.despues.estado, 'publicado');
    assert.match(prop.aviso, /visible/);
    await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    assert.equal(db.filas[0].estado, 'publicado');
    assert.ok(db.filas[0].publicado_at);
  });
});

test('poner_imagen_blog: solo después de un párrafo y con texto alternativo', async () => {
  const kv = new KVMem();
  const db = crearDb([nuevoArticulo()]);
  await conDb(db, async () => {
    const env = { ...ENV, OAUTH_KV: kv };
    await assert.rejects(ejecutar('poner_imagen_blog', { slug: 'casa-en-miramar', indice: 1, imagen_path: 'blog/casa-en-miramar/foto.jpg', imagen_alt: 'Fachada' }, env, ACCESO), /después de un párrafo/);
    await assert.rejects(ejecutar('poner_imagen_blog', { slug: 'casa-en-miramar', indice: 0, imagen_path: 'https://evil.example/x.jpg', imagen_alt: 'Fachada' }, env, ACCESO), /no es válida|inválida|no es válida/);
    const prop = await ejecutar('poner_imagen_blog', { slug: 'casa-en-miramar', indice: 0, imagen_path: 'blog/casa-en-miramar/foto.jpg', imagen_alt: 'Fachada de la casa', pie: 'Entrada' }, env, ACCESO);
    assert.equal(prop.cambio.despues.imagen_path, 'blog/casa-en-miramar/foto.jpg');
    await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    assert.equal(db.filas[0].cuerpo[0].imagen_path, 'blog/casa-en-miramar/foto.jpg');
    assert.equal(db.filas[0].cuerpo[1].imagen_path, undefined);
  });
});

test('vista_previa_blog revisa sin escribir', async () => {
  const db = crearDb([nuevoArticulo({ cuerpo: [] })]);
  await conDb(db, async () => {
    const r = await ejecutar('vista_previa_blog', { slug: 'casa-en-miramar' }, ENV, ACCESO);
    assert.equal(r.listo_para_publicar, false);
    assert.equal(r.direccion_publica, '/blog/casa-en-miramar/');
    assert.ok(!db.llamadas.some((c) => c.metodo !== 'GET'));
  });
});

test('una propuesta de artículo no la confirma otra sesión', async () => {
  const kv = new KVMem();
  const db = crearDb([nuevoArticulo()]);
  await conDb(db, async () => {
    const env = { ...ENV, OAUTH_KV: kv };
    const prop = await ejecutar('editar_articulo', { slug: 'casa-en-miramar', titulo: 'Otro título' }, env, ACCESO);
    await assert.rejects(ejecutar('confirmar_cambio', { id: prop.id }, env, { token: 'b'.repeat(40), userId: 'u-2' }), /otra sesión/);
    assert.equal(db.filas[0].titulo, 'Casa en Miramar');
  });
});

test('slugs y rutas maliciosas se rechazan', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    await assert.rejects(ejecutar('ver_articulo', { slug: '../../etc' }, ENV, ACCESO), /no válida/);
    await assert.rejects(ejecutar('ver_articulo', { slug: 'a?select=*' }, ENV, ACCESO), /no válida/);
  });
});
