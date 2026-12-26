import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verificarAdmin, extraerBearer } from '../lib/mcp/auth.mjs';
import { atenderMcp } from '../lib/mcp/servidor.mjs';
import { DEFINICIONES } from '../lib/mcp/herramientas.mjs';
import { registrar, autorizar, token as tokenOauth, accesoMcp, metadatosServidor } from '../lib/mcp/oauth.mjs';

const SB = 'https://proyecto.supabase.co';
const ENV_BASE = { SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test', COOKIE_ENCRYPTION_KEY: 'clave-de-prueba-larga-0123456789' };
const TOKEN_ADMIN = 'x'.repeat(40);

// ---------- KV en memoria ----------
class KVMem {
  constructor() { this.m = new Map(); }
  async get(k, tipo) { if (!this.m.has(k)) return null; const v = this.m.get(k); return tipo === 'json' ? JSON.parse(v) : v; }
  async put(k, v) { this.m.set(k, String(v)); }
  async delete(k) { this.m.delete(k); }
}

// ---------- Supabase simulado ----------
function crearSupabase({ esAdmin = true, filas = [], clave = 'clave-buena' } = {}) {
  const st = { esAdmin, filas: structuredClone(filas), llamadas: [], contador: 0, rechazarRefresh: false };
  st.fetch = async (url, opts = {}) => {
    const u = String(url);
    st.llamadas.push({ url: u, metodo: opts.method || 'GET', cabeceras: opts.headers || {}, cuerpo: opts.body });
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (u.includes('/auth/v1/token?grant_type=password')) {
      const b = JSON.parse(opts.body);
      if (b.password !== clave) return json({ error: 'invalid' }, 400);
      return json({ access_token: 'sb-acc-' + (++st.contador) + 'x'.repeat(30), refresh_token: 'sb-ref-' + st.contador, expires_in: 3600 });
    }
    if (u.includes('/auth/v1/token?grant_type=refresh_token')) {
      if (st.rechazarRefresh) return json({ error: 'invalid' }, 400);
      return json({ access_token: 'sb-acc-' + (++st.contador) + 'x'.repeat(30), refresh_token: 'sb-ref-' + st.contador, expires_in: 3600 });
    }
    if (u.endsWith('/auth/v1/user')) {
      const t = (opts.headers || {}).Authorization || '';
      return t.startsWith('Bearer sb-acc-') ? json({ id: 'u-1' }) : json({}, 401);
    }
    if (u.endsWith('/rest/v1/rpc/is_admin')) return json(st.esAdmin);
    if (u.includes('/rest/v1/mcp_auditoria')) return json([{ id: 1 }], 201);
    if (u.includes('/rest/v1/propiedades')) {
      const m = (opts.method || 'GET');
      if (m === 'POST') { const nueva = { referencia: 'CC-' + String(9000 + st.filas.length).padStart(4, '0'), estado: JSON.parse(opts.body).estado }; st.filas.push({ ...JSON.parse(opts.body), ...nueva }); return json([nueva], 201); }
      if (m === 'PATCH') {
        const ref = new URL(u).searchParams.get('referencia').replace('eq.', '');
        const cuerpo = JSON.parse(opts.body);
        const f = st.filas.find((x) => x.referencia === ref);
        if (f) Object.assign(f, cuerpo);
        return json([], 200);
      }
      // GET: filtra por referencia si la hay
      const ref = new URL(u).searchParams.get('referencia');
      if (ref) return json(st.filas.filter((x) => 'eq.' + x.referencia === ref).slice(0, 1));
      return json(st.filas);
    }
    if (u.includes('/rest/v1/representantes')) return json([]);
    return json([], 404);
  };
  return st;
}

function conFetch(st, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = st.fetch;
  return Promise.resolve().then(fn).finally(() => { globalThis.fetch = original; });
}

async function hashTest(t) { return b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))); }
const b64u = (bytes) => Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function pkce(verificador) { return b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador))); }

// Hace todo el flujo OAuth y devuelve tokens.
async function conectar(env, { email = 'admin@casascuba.test', password = 'clave-buena' } = {}) {
  const reg = await registrar(new Request('https://x.test/oauth/register', { method: 'POST', body: JSON.stringify({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }) }), env);
  const cliente = await reg.json();
  const verificador = 'v'.repeat(50);
  const desafio = await pkce(verificador);
  const base = { client_id: cliente.client_id, redirect_uri: 'https://claude.ai/api/mcp/auth_callback', code_challenge: desafio, code_challenge_method: 'S256', state: 'est-1', scope: 'mcp' };
  const get = await autorizar(new Request('https://x.test/oauth/authorize?' + new URLSearchParams({ response_type: 'code', ...base })), env);
  assert.equal(get.status, 200);
  const post = await autorizar(new Request('https://x.test/oauth/authorize', { method: 'POST', body: new URLSearchParams({ ...base, email, password }) }), env);
  if (post.status !== 302) return { status: post.status, verificador, cliente, base };
  const dest = new URL(post.headers.get('Location'));
  const codigo = dest.searchParams.get('code');
  assert.equal(dest.searchParams.get('state'), 'est-1');
  const tok = await tokenOauth(new Request('https://x.test/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo, code_verifier: verificador, client_id: cliente.client_id, redirect_uri: base.redirect_uri }) }), env);
  return { status: tok.status, json: await tok.json(), codigo, verificador, cliente, base };
}

function peticion(cuerpo, token = TOKEN_ADMIN) {
  return new Request('https://x.test/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(cuerpo)
  });
}
const acceso = (token, userId = 'u-1') => ({ token, userId });
const llamar = (nombre, args, token = 'sb-acc-1') => ({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nombre, arguments: args } });
async function textoDe(res) { const j = await res.json(); return { error: j.error, isError: j.result && j.result.isError, datos: j.result && !j.result.isError ? JSON.parse(j.result.content[0].text) : null, texto: j.result && j.result.content[0].text }; }

// ---------- auth ----------
test('extraerBearer lee el token de la cabecera', () => {
  assert.equal(extraerBearer(new Request('https://x.test/mcp', { headers: { Authorization: 'Bearer abc.def' } })), 'abc.def');
  assert.equal(extraerBearer(new Request('https://x.test/mcp')), '');
});

test('verificarAdmin: sin token no llama a Supabase; token no válido se rechaza', async () => {
  const st = crearSupabase();
  await conFetch(st, async () => {
    assert.equal((await verificarAdmin('', ENV_BASE)).ok, false);
    assert.equal((await verificarAdmin('corto', ENV_BASE)).ok, false);
    assert.equal(st.llamadas.length, 0);
    assert.equal((await verificarAdmin('y'.repeat(40), ENV_BASE)).motivo, 'token_invalido');
  });
});

test('verificarAdmin: usuario que no es administrador se rechaza', async () => {
  const st = crearSupabase({ esAdmin: false });
  await conFetch(st, async () => {
    const r = await verificarAdmin('sb-acc-1' + 'x'.repeat(30), ENV_BASE);
    assert.deepEqual(r, { ok: false, motivo: 'no_admin' });
  });
});

// ---------- OAuth ----------
test('OAuth completo: registro, PKCE, código de un solo uso y tokens', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase();
  await conFetch(st, async () => {
    const c = await conectar(env);
    assert.equal(c.status, 200);
    assert.equal(c.json.token_type, 'Bearer');
    assert.ok(c.json.access_token && c.json.refresh_token);
    // el código no se puede reutilizar
    const otra = await tokenOauth(new Request('https://x.test/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: c.codigo, code_verifier: c.verificador, client_id: c.cliente.client_id, redirect_uri: c.base.redirect_uri }) }), env);
    assert.equal(otra.status, 400);
  });
});

test('OAuth: verificador PKCE incorrecto o dirección de retorno distinta se rechazan', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase();
  await conFetch(st, async () => {
    const reg = await (await registrar(new Request('https://x.test/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['https://claude.ai/cb'] }) }), env)).json();
    const v = 'w'.repeat(50);
    const base = { client_id: reg.client_id, redirect_uri: 'https://claude.ai/cb', code_challenge: await pkce(v), code_challenge_method: 'S256', state: 's', scope: 'mcp' };
    const post = await autorizar(new Request('https://x.test/oauth/authorize', { method: 'POST', body: new URLSearchParams({ ...base, email: 'a@b.c', password: 'clave-buena' }) }), env);
    const codigo = new URL(post.headers.get('Location')).searchParams.get('code');
    const malo = await tokenOauth(new Request('https://x.test/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo, code_verifier: 'z'.repeat(50), client_id: reg.client_id, redirect_uri: 'https://claude.ai/cb' }) }), env);
    assert.equal(malo.status, 400);
    const post2 = await autorizar(new Request('https://x.test/oauth/authorize', { method: 'POST', body: new URLSearchParams({ ...base, email: 'a@b.c', password: 'clave-buena' }) }), env);
    const codigo2 = new URL(post2.headers.get('Location')).searchParams.get('code');
    const otraUri = await tokenOauth(new Request('https://x.test/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: codigo2, code_verifier: v, client_id: reg.client_id, redirect_uri: 'https://otro.example/cb' }) }), env);
    assert.equal(otraUri.status, 400);
  });
});

test('OAuth: contraseña incorrecta o usuario no admin no reciben código', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ esAdmin: false });
  await conFetch(st, async () => {
    const c = await conectar(env);
    assert.equal(c.status, 401);
  });
  const st2 = crearSupabase();
  await conFetch(st2, async () => {
    const c = await conectar(env, { password: 'mala' });
    assert.equal(c.status, 401);
  });
});

test('OAuth: registro rechaza direcciones de retorno http que no sean localhost', async () => {
  const r = await registrar(new Request('https://x.test/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['http://ejemplo.com/cb'] }) }), { OAUTH_KV: new KVMem() });
  assert.equal(r.status, 400);
});

test('metadatos del servidor de autorización declaran PKCE S256', () => {
  const m = metadatosServidor('https://casascuba.cubacasas911.workers.dev');
  assert.deepEqual(m.code_challenge_methods_supported, ['S256']);
  assert.equal(m.token_endpoint, 'https://casascuba.cubacasas911.workers.dev/oauth/token');
});

test('accesoMcp: token vigente sirve; token caducado o de un admin retirado se corta', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase();
  await conFetch(st, async () => {
    const c = await conectar(env);
    const ok = await accesoMcp(c.json.access_token, env);
    assert.equal(ok.ok, true);
    assert.equal(ok.userId, 'u-1');
    assert.equal(await accesoMcp('token-inventado', env).then((r) => r.ok), false);

    // el administrador deja de serlo: el acceso se corta en la siguiente petición
    st.esAdmin = false;
    st.llamadas.length = 0;
    // forzamos renovación para que se vuelva a comprobar
    const clave = 'tok:' + await hashTest(c.json.access_token);
    const reg = JSON.parse(await kv.get(clave));
    reg.sb_access_exp = 0;
    await kv.put(clave, JSON.stringify(reg));
    assert.equal((await accesoMcp(c.json.access_token, env)).ok, false);
  });
});

// ---------- servidor MCP ----------
test('initialize responde con capacidad de herramientas', async () => {
  const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }), ENV_BASE, acceso('t'));
  const j = await res.json();
  assert.equal(j.result.protocolVersion, '2025-06-18');
  assert.ok(j.result.capabilities.tools);
});

test('tools/list expone lectura y propuestas; ninguna herramienta borra ni cambia verificación', async () => {
  const res = await atenderMcp(peticion({ jsonrpc: '2.0', id: 2, method: 'tools/list' }), ENV_BASE, acceso('t'));
  const nombres = (await res.json()).result.tools.map((t) => t.name).sort();
  assert.deepEqual(nombres, ['actualizar_descripcion', 'buscar_propiedades', 'cambiar_estado', 'cambiar_precio', 'confirmar_cambio', 'crear_borrador', 'editar_articulo', 'enlace_whatsapp', 'listar_blog', 'poner_imagen_blog', 'publicar_articulo', 'revisar_catalogo', 'crear_articulo', 'vista_previa_blog', 'ver_articulo', 'ver_propiedad', 'ver_fotos', 'analizar_fotos', 'elegir_portada', 'ordenar_fotos', 'describir_foto', 'comparar_propiedades', 'similares', 'mejorar_descripcion', 'texto_redes', 'ver_solicitudes', 'atender_solicitud', 'coincidencias', 'resumen_catalogo'].sort());
  for (const prohibida of ['borrar_propiedad', 'eliminar_propiedad', 'cambiar_verificacion', 'subir_foto', 'convertir_moneda']) assert.ok(!nombres.includes(prohibida));
});

test('buscar_propiedades no pide columnas privadas y aplica filtros', async () => {
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', ubicacion_exacta: 'SECRETO', direccion: 'calle 1' }] });
  await conFetch(st, async () => {
    const res = await atenderMcp(peticion(llamar('buscar_propiedades', { municipio: 'Playa', precio_max: 100000 })), ENV_BASE, acceso('sb-acc-1'));
    const t = await textoDe(res);
    assert.ok(!t.texto.includes('SECRETO'));
    assert.ok(!t.texto.includes('calle 1'));
    const consulta = st.llamadas.find((c) => c.url.includes('/rest/v1/propiedades')).url;
    assert.ok(!/ubicacion_exacta|direccion|clientes|mensajes|conversaciones/.test(consulta));
    assert.ok(consulta.includes('precio=lte.100000'));
  });
});

test('referencias con formato raro se rechazan', async () => {
  const st = crearSupabase();
  await conFetch(st, async () => {
    const t = await textoDe(await atenderMcp(peticion(llamar('ver_propiedad', { referencia: 'CC-0001&select=*' })), ENV_BASE, acceso('sb-acc-1')));
    assert.equal(t.isError, true);
  });
});

test('revisar_catalogo detecta descripciones vacías y terrenos con habitaciones', async () => {
  const st = crearSupabase({ filas: [
    { referencia: 'CC-0001', tipo: 'casa', precio: 70000, estado: 'publicado', habitaciones: 2, descripcion: '', fotos: [{ principal: true }] },
    { referencia: 'CC-0002', tipo: 'terreno', precio: 20000, estado: 'borrador', habitaciones: 3, descripcion: 'Terreno amplio con acceso por calle principal y buena luz natural.', fotos: [] }
  ] });
  await conFetch(st, async () => {
    const t = await textoDe(await atenderMcp(peticion(llamar('revisar_catalogo', {})), ENV_BASE, acceso('sb-acc-1')));
    const problemas = t.datos.problemas.map((p) => p.referencia + ':' + p.problema);
    assert.ok(problemas.includes('CC-0001:Descripción vacía'));
    assert.ok(problemas.includes('CC-0002:Terreno con habitaciones: datos contradictorios'));
  });
});

// ---------- fase 2: propuestas y confirmación ----------
test('cambiar_precio: la propuesta muestra antes y después y no escribe nada', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', estado: 'publicado', descripcion: 'Descripción suficientemente larga para el catálogo de prueba.' }] });
  await conFetch(st, async () => {
    const t = await textoDe(await atenderMcp(peticion(llamar('cambiar_precio', { referencia: 'CC-0001', precio: 65000 })), { ...ENV_BASE, OAUTH_KV: new KVMem() }, acceso('sb-acc-1')));
    assert.equal(t.datos.cambio.antes.precio, 70000);
    assert.equal(t.datos.cambio.despues.precio, 65000);
    assert.equal(st.filas[0].precio, 70000);
    assert.ok(!st.llamadas.some((c) => c.metodo === 'PATCH'));
  });
});

test('confirmar_cambio aplica el cambio, registra auditoría y solo una vez', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', estado: 'publicado', descripcion: 'Descripción suficientemente larga para el catálogo de prueba.' }] });
  await conFetch(st, async () => {
    const prop = await textoDe(await atenderMcp(peticion(llamar('cambiar_precio', { referencia: 'CC-0001', precio: 65000 })), env, acceso('sb-acc-1')));
    const conf = await textoDe(await atenderMcp(peticion(llamar('confirmar_cambio', { id: prop.datos.id })), env, acceso('sb-acc-1')));
    assert.equal(conf.datos.guardado, true);
    assert.equal(conf.datos.registrado, true);
    assert.equal(st.filas[0].precio, 65000);
    assert.equal(st.filas[0].moneda, 'USD');
    assert.ok(st.llamadas.some((c) => c.url.includes('/rest/v1/mcp_auditoria') && c.metodo === 'POST'));
    // segunda confirmación: la propuesta ya se usó
    const otra = await textoDe(await atenderMcp(peticion(llamar('confirmar_cambio', { id: prop.datos.id })), env, acceso('sb-acc-1')));
    assert.equal(otra.isError, true);
  });
});

test('confirmar_cambio rechaza si el valor anterior cambió entretanto', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', estado: 'publicado', descripcion: 'Descripción suficientemente larga para el catálogo de prueba.' }] });
  await conFetch(st, async () => {
    const prop = await textoDe(await atenderMcp(peticion(llamar('cambiar_precio', { referencia: 'CC-0001', precio: 65000 })), env, acceso('sb-acc-1')));
    st.filas[0].precio = 68000; // alguien lo cambió antes
    const conf = await textoDe(await atenderMcp(peticion(llamar('confirmar_cambio', { id: prop.datos.id })), env, acceso('sb-acc-1')));
    assert.equal(conf.isError, true);
    assert.equal(st.filas[0].precio, 68000);
  });
});

test('una propuesta no puede confirmarla otro usuario', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', estado: 'publicado', descripcion: 'Descripción suficientemente larga para el catálogo de prueba.' }] });
  await conFetch(st, async () => {
    const prop = await textoDe(await atenderMcp(peticion(llamar('cambiar_precio', { referencia: 'CC-0001', precio: 65000 })), env, acceso('sb-acc-1', 'u-1')));
    const conf = await textoDe(await atenderMcp(peticion(llamar('confirmar_cambio', { id: prop.datos.id })), env, acceso('sb-acc-2', 'u-OTRO')));
    assert.equal(conf.isError, true);
    assert.equal(st.filas[0].precio, 70000);
  });
});

test('crear_borrador propone estado borrador y confirmar lo crea', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase();
  await conFetch(st, async () => {
    const prop = await textoDe(await atenderMcp(peticion(llamar('crear_borrador', { titulo: 'Casa en Miramar', tipo: 'casa', operacion: 'venta', municipio: 'Playa', precio: 80000, moneda: 'USD' })), env, acceso('sb-acc-1')));
    assert.equal(prop.datos.cambio.despues.estado, 'borrador');
    assert.equal(st.filas.length, 0);
    const conf = await textoDe(await atenderMcp(peticion(llamar('confirmar_cambio', { id: prop.datos.id })), env, acceso('sb-acc-1')));
    assert.equal(conf.datos.guardado, true);
    assert.equal(conf.datos.estado, 'borrador');
    assert.equal(st.filas.length, 1);
  });
});

test('cambiar_estado a publicado avisa de que la ficha será pública', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', estado: 'borrador', descripcion: 'Descripción suficientemente larga para el catálogo de prueba.' }] });
  await conFetch(st, async () => {
    const prop = await textoDe(await atenderMcp(peticion(llamar('cambiar_estado', { referencia: 'CC-0001', estado: 'publicado' })), env, acceso('sb-acc-1')));
    assert.match(prop.datos.aviso, /visible al público/);
    assert.equal(st.filas[0].estado, 'borrador');
  });
});

test('actualizar_descripcion no acepta texto vacío', async () => {
  const kv = new KVMem();
  const env = { ...ENV_BASE, OAUTH_KV: kv };
  const st = crearSupabase({ filas: [{ referencia: 'CC-0001', titulo: 'Casa', precio: 70000, moneda: 'USD', estado: 'publicado', descripcion: 'x'.repeat(50) }] });
  await conFetch(st, async () => {
    const t = await textoDe(await atenderMcp(peticion(llamar('actualizar_descripcion', { referencia: 'CC-0001', descripcion: '   ' })), env, acceso('sb-acc-1')));
    assert.equal(t.isError, true);
  });
});

test('método desconocido, petición sin id y GET controlados', async () => {
  const j = await (await atenderMcp(peticion({ jsonrpc: '2.0', id: 7, method: 'resources/list' }), ENV_BASE, acceso('t'))).json();
  assert.equal(j.error.code, -32601);
  const n = await atenderMcp(peticion({ jsonrpc: '2.0', method: 'notifications/initialized' }), ENV_BASE, acceso('t'));
  assert.equal(n.status, 202);
  const g = await atenderMcp(new Request('https://x.test/mcp', { method: 'GET' }), ENV_BASE, acceso('t'));
  assert.equal(g.status, 405);
});

test('definiciones de herramientas tienen esquema y descripción', () => {
  for (const d of DEFINICIONES) {
    assert.equal(d.inputSchema.type, 'object');
    assert.ok(d.description.length > 10);
  }
});

test('la página de login no bloquea la redirección de vuelta al cliente (sin form-action)', async () => {
  const env = { ...ENV_BASE, OAUTH_KV: new KVMem() };
  const reg = await (await registrar(new Request('https://x.test/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] }) }), env)).json();
  const r = await autorizar(new Request('https://x.test/oauth/authorize?' + new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: 'https://claude.ai/api/mcp/auth_callback', code_challenge: await pkce('q'.repeat(50)), code_challenge_method: 'S256', state: 's' })), env);
  const csp = r.headers.get('Content-Security-Policy');
  assert.ok(!/form-action/.test(csp));
});
