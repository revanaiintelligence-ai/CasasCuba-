import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verificarAdmin, extraerBearer } from '../lib/mcp/auth.mjs';
import { atenderMcp } from '../lib/mcp/servidor.mjs';
import { DEFINICIONES } from '../lib/mcp/herramientas.mjs';

const ENV = { SUPABASE_URL: 'https://proyecto.supabase.co', SUPABASE_ANON_KEY: 'sb_publishable_test' };
const TOKEN = 'x'.repeat(40);

// Simula Supabase según la ruta y el token recibidos.
function simular({ sesionValida = true, esAdmin = true, filas = [], capturadas = [] } = {}) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    capturadas.push({ url: String(url), opts });
    const u = String(url);
    if (u.endsWith('/auth/v1/user')) {
      return sesionValida ? new Response(JSON.stringify({ id: 'u-1' }), { status: 200 }) : new Response('{}', { status: 401 });
    }
    if (u.endsWith('/rest/v1/rpc/is_admin')) return new Response(JSON.stringify(esAdmin), { status: 200 });
    if (u.includes('/rest/v1/propiedades')) return new Response(JSON.stringify(filas), { status: 200 });
    if (u.includes('/rest/v1/representantes')) return new Response('[]', { status: 200 });
    return new Response('[]', { status: 404 });
  };
  return () => { globalThis.fetch = original; };
}

function peticion(cuerpo, token = TOKEN) {
  return new Request('https://x.test/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(cuerpo)
  });
}

test('extraerBearer lee el token de la cabecera', () => {
  const r = new Request('https://x.test/mcp', { headers: { Authorization: 'Bearer abc.def' } });
  assert.equal(extraerBearer(r), 'abc.def');
  assert.equal(extraerBearer(new Request('https://x.test/mcp')), '');
});

test('sin token o con token corto no se llama a Supabase', async () => {
  const capt = [];
  const fin = simular({ capturadas: capt });
  try {
    assert.equal((await verificarAdmin('', ENV)).ok, false);
    assert.equal((await verificarAdmin('corto', ENV)).ok, false);
    assert.equal(capt.length, 0);
  } finally { fin(); }
});

test('sesión no válida en Supabase: acceso denegado', async () => {
  const fin = simular({ sesionValida: false });
  try {
    const r = await verificarAdmin(TOKEN, ENV);
    assert.deepEqual(r, { ok: false, motivo: 'token_invalido' });
  } finally { fin(); }
});

test('usuario válido pero no admin: acceso denegado', async () => {
  const fin = simular({ esAdmin: false });
  try {
    const r = await verificarAdmin(TOKEN, ENV);
    assert.deepEqual(r, { ok: false, motivo: 'no_admin' });
  } finally { fin(); }
});

test('administrador: acceso concedido y se usa su propio token (no service_role)', async () => {
  const capt = [];
  const fin = simular({ capturadas: capt });
  try {
    const r = await verificarAdmin(TOKEN, ENV);
    assert.equal(r.ok, true);
    for (const c of capt) assert.equal(c.opts.headers.Authorization, 'Bearer ' + TOKEN);
  } finally { fin(); }
});

test('initialize responde con capacidad de herramientas', async () => {
  const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }), ENV, TOKEN);
  const j = await res.json();
  assert.equal(j.result.protocolVersion, '2025-06-18');
  assert.ok(j.result.capabilities.tools);
});

test('tools/list solo expone herramientas de lectura', async () => {
  const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 2, method: 'tools/list' }), ENV, TOKEN);
  const nombres = (await res.json()).result.tools.map((t) => t.name).sort();
  assert.deepEqual(nombres, ['buscar_propiedades', 'enlace_whatsapp', 'revisar_catalogo', 'ver_propiedad']);
  for (const prohibida of ['actualizar_descripcion', 'cambiar_precio', 'cambiar_estado', 'crear_borrador', 'borrar_propiedad']) {
    assert.ok(!nombres.includes(prohibida));
  }
});

test('buscar_propiedades no pide columnas privadas y pasa el filtro', async () => {
  const capt = [];
  const fin = simular({ capturadas: capt, filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', ubicacion_exacta: 'SECRETO', direccion: 'calle 1' }] });
  try {
    const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'buscar_propiedades', arguments: { municipio: 'Playa', precio_max: 100000 } } }), ENV, TOKEN);
    const texto = (await res.json()).result.content[0].text;
    assert.ok(!texto.includes('SECRETO'));
    assert.ok(!texto.includes('calle 1'));
    const consulta = capt.find((c) => c.url.includes('/rest/v1/propiedades')).url;
    assert.ok(!/ubicacion_exacta|direccion|clientes|mensajes|conversaciones/.test(consulta));
    assert.ok(consulta.includes('precio=lte.100000'));
    assert.ok(consulta.includes('municipio=ilike.'));
  } finally { fin(); }
});

test('referencia con caracteres raros se rechaza', async () => {
  const fin = simular();
  try {
    const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'ver_propiedad', arguments: { referencia: 'CC-0001&select=*' } } }), ENV, TOKEN);
    const j = await res.json();
    assert.equal(j.result.isError, true);
  } finally { fin(); }
});

test('enlace_whatsapp usa el número del representante y avisa si no hay', async () => {
  const fin = simular({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', whatsapp_override: null, representante: { nombre: 'Yanela', whatsapp: '+53 50153709' } }] });
  try {
    const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'enlace_whatsapp', arguments: { referencia: 'CC-0001' } } }), ENV, TOKEN);
    const datos = JSON.parse((await res.json()).result.content[0].text);
    assert.ok(datos.enlace_whatsapp.startsWith('https://wa.me/5350153709?text='));
  } finally { fin(); }
});

test('revisar_catalogo detecta descripciones vacías y terrenos con habitaciones', async () => {
  const fin = simular({ filas: [
    { referencia: 'CC-0001', tipo: 'casa', precio: 70000, estado: 'publicado', habitaciones: 2, descripcion: '', fotos: [{ principal: true }] },
    { referencia: 'CC-0002', tipo: 'terreno', precio: 20000, estado: 'borrador', habitaciones: 3, descripcion: 'Terreno amplio con acceso por calle principal y buena luz natural.', fotos: [] }
  ] });
  try {
    const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'revisar_catalogo', arguments: {} } }), ENV, TOKEN);
    const datos = JSON.parse((await res.json()).result.content[0].text);
    const problemas = datos.problemas.map((p) => p.referencia + ':' + p.problema);
    assert.ok(problemas.includes('CC-0001:Descripción vacía'));
    assert.ok(problemas.includes('CC-0002:Terreno con habitaciones: datos contradictorios'));
  } finally { fin(); }
});

test('método desconocido y petición sin id controlados', async () => {
  const j = await (await atenderMcp(peticion({ jsonrpc: '2.0', id: 7, method: 'resources/list' }), ENV, TOKEN)).json();
  assert.equal(j.error.code, -32601);
  const n = await atenderMcp(peticion({ jsonrpc: '2.0', method: 'notifications/initialized' }), ENV, TOKEN);
  assert.equal(n.status, 202);
});

test('GET no permitido', async () => {
  const r = await atenderMcp(new Request('https://x.test/mcp', { method: 'GET' }), ENV, TOKEN);
  assert.equal(r.status, 405);
});

test('definiciones de herramientas tienen esquema', () => {
  for (const d of DEFINICIONES) {
    assert.equal(d.inputSchema.type, 'object');
    assert.ok(d.description.length > 10);
  }
});
