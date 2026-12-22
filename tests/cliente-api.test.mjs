import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manejarCliente } from '../lib/cliente-api.mjs';

const ENV = { SUPABASE_URL: 'https://ejemplo.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'CLAVE-SERVIDOR-PRUEBA', CLIENTES_HMAC_SECRET: 'secreto-de-prueba-largo-123456' };

function peticion(path, cuerpo, cookie) {
  const h = { 'content-type': 'application/json' };
  if (cookie) h.cookie = cookie;
  return new Request('https://casascuba.example' + path, { method: cuerpo === undefined ? 'GET' : 'POST', headers: h, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
}

function conFetchFalso(respuestas) {
  const originalFetch = globalThis.fetch;
  const llamadas = [];
  let i = 0;
  globalThis.fetch = async (url, init) => {
    llamadas.push({ url: String(url), init });
    const r = respuestas[Math.min(i++, respuestas.length - 1)];
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status || 200 });
  };
  return { llamadas, restaurar: () => { globalThis.fetch = originalFetch; } };
}

const registroValido = { nombre: 'Ana', telefono: '+5355555555', tipo: 'comprador', palabra_clave: 'Mirador2026', consentimiento: true };

test('registro sin datos completos devuelve 400', async () => {
  const r = await manejarCliente(peticion('/api/cliente/registro', { nombre: 'Ana' }), ENV);
  assert.equal(r.status, 400);
});

test('registro correcto devuelve CL-código y cookie de sesión segura', async () => {
  const f = conFetchFalso([{ status: 200, body: [] }, { status: 201, body: [{ id: 'abc', codigo: 'CL-0001' }] }]);
  try {
    const r = await manejarCliente(peticion('/api/cliente/registro', registroValido), ENV);
    assert.equal(r.status, 201);
    const datos = await r.json();
    assert.equal(datos.codigo, 'CL-0001');
    const cookie = r.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /Secure/);
    assert.match(cookie, /SameSite=Strict/);
    // La palabra clave no viaja a la base de datos en claro.
    const insert = f.llamadas[1].init.body;
    assert.ok(!insert.includes('Mirador2026') && !insert.includes('mirador2026'));
  } finally { f.restaurar(); }
});

test('palabra clave ya usada devuelve 409 con mensaje de no disponible', async () => {
  const f = conFetchFalso([{ status: 200, body: [{ telefono: '+5399999999', palabra_clave_indice: 'x' }] }]);
  try {
    const r = await manejarCliente(peticion('/api/cliente/registro', registroValido), ENV);
    assert.equal(r.status, 409);
    assert.match((await r.json()).error, /no está disponible/);
  } finally { f.restaurar(); }
});

test('entrada con clave incorrecta responde de forma genérica', async () => {
  const f = conFetchFalso([{ status: 200, body: [] }]);
  try {
    const r = await manejarCliente(peticion('/api/cliente/entrada', { nombre: 'Ana', telefono: '+5355555555', palabra_clave: 'otraclave' }), ENV);
    assert.equal(r.status, 401);
    assert.match((await r.json()).error, /incorrectos/);
  } finally { f.restaurar(); }
});

test('sin sesión, yo devuelve 401', async () => {
  const r = await manejarCliente(peticion('/api/cliente/yo'), ENV);
  assert.equal(r.status, 401);
});

test('faltan secretos: 503 sin revelar cuál', async () => {
  const r = await manejarCliente(peticion('/api/cliente/registro', registroValido), { SUPABASE_URL: 'x' });
  assert.equal(r.status, 503);
});
