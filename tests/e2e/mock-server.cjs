// Servidor de pruebas: sirve /public, ejecuta las funciones reales de Netlify y simula
// la API REST de Supabase (PostgREST) con filtros reales sobre datos en memoria.
const http = require('http'), fs = require('fs'), path = require('path');
const PUB = path.join(__dirname, '../../public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };

function foto(ref, n, color) {
  return { path: `${ref}/${n}.svg`, thumb_path: `${ref}/${n}.svg`, principal: n === 1, orden: n, color };
}
const rep = { id: 'r1', nombre: 'Rolando', whatsapp: '+53 55661906', activo: true, orden: 1 };
const rep2 = { id: 'r2', nombre: 'Yanela', whatsapp: '+53 50153709', activo: true, orden: 2 };
const base = (o) => ({ destacada: false, negociable: false, otras_caracteristicas: [], enlaces_fotos: [], fotos: [], created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o });
const DB = {
  propiedades: [
    base({ id: 'p1', referencia: 'CC-0001', titulo: 'Casa con piscina en Miramar', tipo: 'casa', operacion: 'venta', estado: 'publicado', provincia: 'La Habana', municipio: 'Playa', zona: 'Miramar', precio: 120000, moneda: 'USD', habitaciones: 4, banos: 3, superficie_construida: 220, piscina: true, garaje: true, destacada: true, verificacion: 3, representante_id: 'r1', publicada_at: '2026-12-10T00:00:00Z', descripcion: 'Casa amplia.\nMuy cerca del mar.', fotos: [foto('CC-0001', 1), foto('CC-0001', 2)] }),
    base({ id: 'p2', referencia: 'CC-0002', titulo: 'Apartamento en el Vedado', tipo: 'apartamento', operacion: 'alquiler', estado: 'publicado', provincia: 'La Habana', municipio: 'Plaza', zona: 'Vedado', precio: 500, moneda: 'USD', habitaciones: 2, banos: 1, representante_id: 'r2', publicada_at: '2026-12-09T00:00:00Z', fotos: [foto('CC-0002', 1)] }),
    base({ id: 'p3', referencia: 'CC-0003', titulo: 'Casa en Santiago', tipo: 'casa', operacion: 'venta', estado: 'publicado', provincia: 'Santiago de Cuba', municipio: 'Santiago de Cuba', zona: 'Vista Alegre', precio: 40000, moneda: 'EUR', habitaciones: 3, banos: 1, representante_id: 'r1', publicada_at: '2026-12-08T00:00:00Z' }),
    base({ id: 'p4', referencia: 'CC-0004', titulo: 'BORRADOR secreto', tipo: 'casa', operacion: 'venta', estado: 'borrador', provincia: 'La Habana', municipio: 'Playa', precio: 1, moneda: 'USD' }),
    base({ id: 'p5', referencia: 'CC-0005', titulo: 'Terreno reservado', tipo: 'terreno', operacion: 'venta', estado: 'reservado', provincia: 'Mayabeque', municipio: 'Güines', precio: 15000, moneda: 'USD', publicada_at: '2026-12-07T00:00:00Z' }),
    base({ id: 'p6', referencia: 'CC-0006', titulo: 'VENDIDA no visible en catálogo', tipo: 'casa', operacion: 'venta', estado: 'vendido', provincia: 'La Habana', municipio: 'Playa', precio: 99000, moneda: 'USD', publicada_at: '2026-11-01T00:00:00Z' }),
    base({ id: 'p7', referencia: 'CC-0007', titulo: 'RETIRADA oculta', tipo: 'casa', operacion: 'venta', estado: 'retirado', provincia: 'La Habana', municipio: 'Playa', precio: 77000, moneda: 'USD' })
  ],
  representantes: [rep, rep2],
  config: [{ clave: 'general', valor: { agencia_nombre: 'CasasCuba Real Estate', eslogan: 'Propiedades verificadas. Gestión profesional.', presentacion: 'Agencia de prueba.', whatsapp_general: '+53 52222222', email: 'info@casascuba.test', mensaje_whatsapp: '' } }]
};
const PUBLICOS = ['publicado', 'reservado', 'vendido', 'alquilado'];

// Lee de netlify.toml las cabeceras reales de /admin/* para probar con la MISMA política que se desplegará.
function cabecerasAdmin() {
  const t = fs.readFileSync(path.join(__dirname, '../../netlify.toml'), 'utf8');
  const bloque = t.split('[[headers]]').find((b) => /for\s*=\s*"\/admin\/\*"/.test(b)) || '';
  const out = {};
  for (const l of bloque.split('\n')) { const m = /^\s*([A-Za-z-]+)\s*=\s*"(.*)"\s*$/.exec(l); if (m && m[1] !== 'for') out[m[1]] = m[2]; }
  return out;
}

function filtrar(tabla, params) {
  let filas = DB[tabla].slice();
  const OPS = (v, f) => {
    const m = /^(eq|gte|lte|in|ilike)\.(.*)$/.exec(v); if (!m) return true;
    const [, op, arg] = m;
    if (op === 'in') return arg.slice(1, -1).split(',').includes(String(f));
    if (op === 'eq') return String(f) === arg;
    if (op === 'gte') return f != null && Number(f) >= Number(arg);
    if (op === 'lte') return f != null && Number(f) <= Number(arg);
    if (op === 'ilike') return String(f || '').toLowerCase().includes(arg.replace(/\*/g, '').toLowerCase());
    return true;
  };
  const reservadas = new Set(['select', 'order', 'limit', 'offset', 'or', 'fotos.order', 'fotos.limit']);
  for (const [k, v] of params.entries()) {
    if (reservadas.has(k)) continue;
    filas = filas.filter((r) => OPS(v, r[k]));
  }
  if (params.get('or')) {
    const alts = params.get('or').slice(1, -1).split(',').map((a) => { const [c, ...r] = a.split('.'); return [c, r.join('.')]; });
    filas = filas.filter((r) => alts.some(([c, v]) => OPS(v, r[c])));
  }
  return filas;
}

function rest(req, res, url) {
  const tabla = url.pathname.replace('/rest/v1/', '');
  if (tabla === 'ubicaciones_publicas') {
    const set = new Map();
    DB.propiedades.filter((p) => ['publicado', 'reservado'].includes(p.estado) && p.provincia && p.municipio).forEach((p) => set.set(p.provincia + '|' + p.municipio + '|' + p.zona, { provincia: p.provincia, municipio: p.municipio, zona: p.zona || null }));
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify([...set.values()]));
  }
  if (!DB[tabla]) { res.writeHead(404); return res.end('[]'); }
  let filas = filtrar(tabla, url.searchParams);
  if (tabla === 'propiedades') filas = filas.filter((p) => PUBLICOS.includes(p.estado)); // RLS anon
  if (tabla === 'representantes') filas = filas.filter((r) => r.activo);
  const total = filas.length;
  const orden = url.searchParams.get('order');
  if (orden) {
    const [col, dir = 'asc'] = orden.split(',')[0].split('.');
    filas.sort((a, b) => ((a[col] ?? -Infinity) > (b[col] ?? -Infinity) ? 1 : -1) * (dir === 'desc' ? -1 : 1));
  }
  const off = parseInt(url.searchParams.get('offset') || '0', 10), lim = parseInt(url.searchParams.get('limit') || '1000', 10);
  filas = filas.slice(off, off + lim);
  const sel = url.searchParams.get('select') || '*';
  if (tabla === 'propiedades') {
    filas = filas.map((p) => { const o = { ...p }; if (!sel.includes('fotos')) delete o.fotos; if (sel.includes('representante:')) o.representante = [rep, rep2].find((r) => r.id === p.representante_id) || null; return o; });
  }
  res.writeHead(200, { 'content-type': 'application/json', 'content-range': `${filas.length ? off : '*'}-${off + filas.length - 1}/${total}` });
  res.end(JSON.stringify(filas));
}

module.exports = async function iniciar(port = 0) {
  process.env.SUPABASE_ANON_KEY = 'anon-test';
  const srv = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/rest/v1/')) return rest(req, res, url);
      if (url.pathname.startsWith('/storage/v1/object/public/fotos/')) {
        const c = ['#7a5f33', '#444', '#2a4a5a'][url.pathname.length % 3];
        res.writeHead(200, { 'content-type': 'image/svg+xml' });
        return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="${c}"/><text x="50%" y="50%" fill="#fff" font-size="40" text-anchor="middle">${url.pathname.split('/').slice(-2).join('/')}</text></svg>`);
      }
      const f = async (mod, ctx) => {
        const body = Buffer.concat(await (async () => { const a = []; for await (const c of req) a.push(c); return a; })());
        const r = new Request(url.href, { method: req.method });
        const out = await mod.default(r, ctx || {});
        res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
      };
      process.env.SUPABASE_URL = `http://localhost:${srv.address().port}`;
      process.env.SITE_URL = `http://localhost:${srv.address().port}`;
      let m;
      if (url.pathname === '/config.js') return f(await import('../../netlify/functions/env-config.mjs'));
      if (url.pathname === '/sitemap.xml') return f(await import('../../netlify/functions/sitemap.mjs'));
      if (url.pathname === '/robots.txt') return f(await import('../../netlify/functions/robots.mjs'));
      if ((m = /^\/(?:p|propiedad)\/([^/]+)$/.exec(url.pathname))) return f(await import('../../netlify/functions/ficha.mjs'), { params: { ref: m[1] } });
      let rel = url.pathname === '/' ? '/index.html' : url.pathname;
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.join(PUB, rel);
      if (!fp.startsWith(PUB) || !fs.existsSync(fp)) { res.writeHead(404); return res.end('no'); }
      const extra = url.pathname.startsWith('/admin') ? cabecerasAdmin() : {};
      res.writeHead(200, { 'content-type': MIME[path.extname(fp)] || 'application/octet-stream', ...extra }); res.end(fs.readFileSync(fp));
    } catch (e) { console.error(e); res.writeHead(500); res.end(String(e)); }
  });
  await new Promise((ok) => srv.listen(port, ok));
  return { srv, port: srv.address().port, DB };
};
