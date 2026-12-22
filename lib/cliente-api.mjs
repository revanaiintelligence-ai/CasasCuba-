// API de clientes de CasasCuba: registro, entrada, sesión y salida.
// Usa la clave service_role solo en el servidor (secreto del Worker). Nunca llega al navegador.
import {
  validarRegistro, normalizarTelefono, normalizarPalabraClave, nuevaSal, hashPalabraClave,
  indiceUnico, verificarPalabraClave, trasIntentoFallido, estaBloqueado
} from './clientes.mjs';

const CAB = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const COOKIE = 'cc_cliente';
const DURACION_S = 30 * 24 * 3600;
const MSG_ENTRADA = 'Nombre, teléfono o palabra clave incorrectos.';

function json(obj, status, cookie) {
  const h = new Headers(CAB);
  if (cookie) h.set('Set-Cookie', cookie);
  return new Response(JSON.stringify(obj), { status: status || 200, headers: h });
}

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function firmar(texto, secreto) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('sesion|' + secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(texto)));
}

// Token de sesión: base64(JSON{id,exp}) + "." + firma HMAC. Caduca a los 30 días.
export async function crearSesion(id, secreto) {
  const payload = btoa(JSON.stringify({ id, exp: Date.now() + DURACION_S * 1000 }));
  return payload + '.' + (await firmar(payload, secreto));
}

export async function leerSesion(request, secreto) {
  const cab = request.headers.get('cookie') || '';
  const m = new RegExp('(?:^|; )' + COOKIE + '=([^;]+)').exec(cab);
  if (!m) return null;
  const [payload, firma] = m[1].split('.');
  if (!payload || !firma || firma !== (await firmar(payload, secreto))) return null;
  try {
    const datos = JSON.parse(atob(payload));
    return datos.exp > Date.now() ? datos.id : null;
  } catch (err) {
    return null;
  }
}

function cookieSesion(token) {
  return COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + DURACION_S;
}
function cookieBorrada() {
  return COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
}

export async function sb(env, ruta, opts) {
  const o = opts || {};
  const clave = env.SUPABASE_SERVICE_ROLE_KEY;
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/' + ruta, {
    method: o.method || 'GET',
    headers: {
      apikey: clave, Authorization: 'Bearer ' + clave,
      'Content-Type': 'application/json', Prefer: o.prefer || 'return=representation'
    },
    body: o.body ? JSON.stringify(o.body) : undefined
  });
  const datos = r.status === 204 ? null : await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, datos };
}

async function leerCuerpo(request) {
  if ((request.headers.get('content-type') || '').indexOf('application/json') < 0) return null;
  try { return await request.json(); } catch (err) { return null; }
}

async function registrar(request, env) {
  const d = await leerCuerpo(request);
  if (!d) return json({ error: 'Solicitud no válida.' }, 400);
  const v = validarRegistro(d);
  if (!v.ok) return json({ error: 'Revisa los datos del formulario.', errores: v.errores }, 400);

  const indice = await indiceUnico(v.valor.palabra_clave, env.CLIENTES_HMAC_SECRET);
  const dup = await sb(env, 'clientes?select=telefono,palabra_clave_indice&or=(telefono.eq.' +
    encodeURIComponent(v.valor.telefono) + ',palabra_clave_indice.eq.' + indice + ')&limit=1');
  if (dup.ok && dup.datos && dup.datos.length) {
    if (dup.datos[0].telefono === v.valor.telefono) return json({ error: 'Ya existe un registro con este teléfono.' }, 409);
    return json({ error: 'Esa palabra clave no está disponible. Elige otra.', errores: { palabra_clave: 'No disponible.' } }, 409);
  }

  const sal = nuevaSal();
  const hash = await hashPalabraClave(v.valor.palabra_clave, sal);
  const ins = await sb(env, 'clientes', {
    method: 'POST',
    body: {
      nombre: v.valor.nombre, telefono: v.valor.telefono, tipo: v.valor.tipo, tipo_otro: v.valor.tipo_otro,
      palabra_clave_hash: hash, palabra_clave_sal: sal, palabra_clave_indice: indice,
      consentimiento_at: new Date().toISOString()
    }
  });
  if (!ins.ok) {
    if (ins.status === 409) return json({ error: 'Ya existe un registro con estos datos.' }, 409);
    return json({ error: 'No se pudo completar el registro (código ' + ins.status + '). Inténtalo más tarde.' }, 502);
  }
  const fila = ins.datos[0];
  const token = await crearSesion(fila.id, env.CLIENTES_HMAC_SECRET);
  return json({ codigo: fila.codigo, nombre: v.valor.nombre }, 201, cookieSesion(token));
}

async function entrar(request, env) {
  const d = await leerCuerpo(request);
  if (!d) return json({ error: MSG_ENTRADA }, 401);
  const tel = normalizarTelefono(d.telefono);
  const clave = normalizarPalabraClave(d.palabra_clave);
  const nombre = String(d.nombre || '').trim().toLowerCase();
  if (!tel || !clave || !nombre) return json({ error: MSG_ENTRADA }, 401);

  const r = await sb(env, 'clientes?telefono=eq.' + encodeURIComponent(tel) +
    '&select=id,codigo,nombre,palabra_clave_hash,palabra_clave_sal,intentos_fallidos,bloqueado_hasta,estado');
  const c = r.ok && r.datos && r.datos[0];
  if (!c || c.estado !== 'activo') return json({ error: MSG_ENTRADA }, 401);
  if (estaBloqueado(c)) return json({ error: 'Acceso temporalmente bloqueado. Inténtalo más tarde.' }, 429);

  const claveOk = await verificarPalabraClave(clave, c.palabra_clave_sal, c.palabra_clave_hash);
  if (!claveOk || c.nombre.toLowerCase() !== nombre) {
    await sb(env, 'clientes?id=eq.' + c.id, { method: 'PATCH', prefer: 'return=minimal', body: trasIntentoFallido(c) });
    return json({ error: MSG_ENTRADA }, 401);
  }
  await sb(env, 'clientes?id=eq.' + c.id, {
    method: 'PATCH', prefer: 'return=minimal',
    body: { intentos_fallidos: 0, bloqueado_hasta: null, ultima_actividad: new Date().toISOString() }
  });
  const token = await crearSesion(c.id, env.CLIENTES_HMAC_SECRET);
  return json({ codigo: c.codigo, nombre: c.nombre }, 200, cookieSesion(token));
}

async function yo(request, env) {
  const id = await leerSesion(request, env.CLIENTES_HMAC_SECRET);
  if (!id) return json({ error: 'Sesión no iniciada.' }, 401);
  const r = await sb(env, 'clientes?id=eq.' + encodeURIComponent(id) + '&select=codigo,nombre,tipo,tipo_otro,estado');
  const c = r.ok && r.datos && r.datos[0];
  if (!c || c.estado !== 'activo') return json({ error: 'Sesión no válida.' }, 401, cookieBorrada());
  return json({ codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, tipo_otro: c.tipo_otro });
}

// Devuelve el cliente activo de la sesión actual, o null.
export async function clienteActivo(request, env) {
  const id = await leerSesion(request, env.CLIENTES_HMAC_SECRET);
  if (!id) return null;
  const r = await sb(env, 'clientes?id=eq.' + encodeURIComponent(id) + '&select=id,codigo,nombre,estado');
  const c = r.ok && r.datos && r.datos[0];
  return c && c.estado === 'activo' ? c : null;
}

export async function manejarCliente(request, env) {
  const path = new URL(request.url).pathname;
  const metodo = request.method;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.CLIENTES_HMAC_SECRET) {
    return json({ error: 'Servicio no disponible.' }, 503);
  }
  if (metodo === 'POST' && path === '/api/cliente/registro') return registrar(request, env);
  if (metodo === 'POST' && path === '/api/cliente/entrada') return entrar(request, env);
  if (metodo === 'GET' && path === '/api/cliente/yo') return yo(request, env);
  if (metodo === 'POST' && path === '/api/cliente/salir') return json({ ok: true }, 200, cookieBorrada());
  return json({ error: 'No encontrado.' }, 404);
}
