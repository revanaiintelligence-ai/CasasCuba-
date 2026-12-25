// OAuth 2.1 mínimo para el conector MCP (sin dependencias).
// - Registro dinámico de clientes (RFC 7591), código de autorización con PKCE S256 (RFC 7636).
// - El administrador inicia sesión con su cuenta de Supabase Auth; solo se emiten tokens si is_admin() es verdadero.
// - Los tokens de acceso/refresco se guardan con hash SHA-256 en KV. El token de Supabase se guarda cifrado (AES-GCM)
//   con COOKIE_ENCRYPTION_KEY (secreto del Worker). Nunca se usa service_role.
import { verificarAdmin } from './auth.mjs';

const T_ACCESO = 3600;                 // 1 h
const T_REFRESCO = 30 * 24 * 3600;     // 30 días
const T_CODIGO = 120;                  // 2 min
const ALCANCE = 'mcp';

const enc = new TextEncoder();
const CAB_JSON = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

// ---------- utilidades ----------
function b64u(bytes) {
  let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function aleatorio(n = 32) { const b = new Uint8Array(n); crypto.getRandomValues(b); return b64u(b); }
async function sha256u(texto) { return b64u(await crypto.subtle.digest('SHA-256', enc.encode(texto))); }
function escapar(v) { return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
const ahora = () => Math.floor(Date.now() / 1000);

function desdeB64u(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function claveCifrado(env) {
  if (!env.COOKIE_ENCRYPTION_KEY) throw new Error('Falta COOKIE_ENCRYPTION_KEY');
  const raw = await crypto.subtle.digest('SHA-256', enc.encode(env.COOKIE_ENCRYPTION_KEY));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function cifrar(env, texto) {
  const iv = new Uint8Array(12); crypto.getRandomValues(iv);
  const buf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await claveCifrado(env), enc.encode(texto));
  return b64u(iv) + '.' + b64u(buf);
}
async function descifrar(env, valor) {
  const [iv, datos] = String(valor).split('.');
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: desdeB64u(iv) }, await claveCifrado(env), desdeB64u(datos));
  return new TextDecoder().decode(buf);
}

function json(obj, status = 200) { return new Response(JSON.stringify(obj), { status, headers: CAB_JSON }); }
function errorOauth(codigo, descripcion, status = 400) { return json({ error: codigo, error_description: descripcion }, status); }

function redirectUriValida(uri) {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  } catch { return false; }
}

// ---------- metadatos ----------
export function metadatosRecurso(origen) {
  return {
    resource: origen + '/mcp',
    authorization_servers: [origen],
    bearer_methods_supported: ['header'],
    scopes_supported: [ALCANCE]
  };
}
export function metadatosServidor(origen) {
  return {
    issuer: origen,
    authorization_endpoint: origen + '/oauth/authorize',
    token_endpoint: origen + '/oauth/token',
    registration_endpoint: origen + '/oauth/register',
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [ALCANCE]
  };
}

// ---------- registro de clientes ----------
export async function registrar(request, env) {
  if (request.method !== 'POST') return new Response('Método no permitido.', { status: 405 });
  let cuerpo;
  try { cuerpo = await request.json(); } catch { return errorOauth('invalid_client_metadata', 'JSON no válido.'); }
  const uris = Array.isArray(cuerpo && cuerpo.redirect_uris) ? cuerpo.redirect_uris : [];
  if (!uris.length || uris.length > 5 || !uris.every(redirectUriValida)) {
    return errorOauth('invalid_redirect_uri', 'Las direcciones de retorno deben ser https (o localhost).');
  }
  const id = 'mcp_' + aleatorio(16);
  const nombre = String(cuerpo.client_name || 'Cliente MCP').slice(0, 100);
  await env.OAUTH_KV.put('client:' + id, JSON.stringify({ nombre, redirect_uris: uris }));
  return json({
    client_id: id, client_id_issued_at: ahora(), client_name: nombre, redirect_uris: uris,
    token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'], scope: ALCANCE
  }, 201);
}

async function clienteValido(env, id, uri) {
  if (!id) return null;
  const c = await env.OAUTH_KV.get('client:' + id, 'json');
  if (!c) return null;
  if (!c.redirect_uris.includes(uri)) return null;
  return c;
}

// ---------- autorización (login del administrador) ----------
const MSG_LOGIN = 'Correo o contraseña no válidos, o la cuenta no tiene permiso de administrador.';

function paginaLogin(p, mensaje = '', status = 200) {
  const campos = ['client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope']
    .map((k) => `<input type="hidden" name="${k}" value="${escapar(p[k] || '')}">`).join('');
  const estilo = 'width:100%;padding:10px;border-radius:6px;border:1px solid #444;background:#1d1d1d;color:#f4f1ea';
  const html = `<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Acceso de administrador | CasasCuba</title>
<body style="font-family:system-ui,sans-serif;background:#121212;color:#f4f1ea;margin:0;padding:24px;display:flex;justify-content:center">
<form method="post" action="/oauth/authorize" style="max-width:340px;width:100%;display:grid;gap:12px">
<h1 style="font-size:1.3rem;margin:0">Acceso de administrador</h1>
<p style="margin:0;color:#c9c3b6;font-size:.95rem">Inicie sesión con su cuenta de administrador de CasasCuba para conectar el catálogo.</p>
${campos}
<label>Correo<input name="email" type="email" required autocomplete="username" style="${estilo}"></label>
<label>Contraseña<input name="password" type="password" required autocomplete="current-password" style="${estilo}"></label>
${mensaje ? `<p role="alert" style="color:#ff8a80;margin:0">${escapar(mensaje)}</p>` : ''}
<button type="submit" style="padding:12px;border:0;border-radius:6px;background:#c9a646;color:#121212;font-weight:700">Conectar</button>
</form></body></html>`;
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': "default-src 'none'; form-action 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
}

const CAMPOS_AUTORIZACION = ['client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope'];

async function validarAutorizacion(env, p) {
  if (!(await clienteValido(env, p.client_id, p.redirect_uri))) return 'Cliente o dirección de retorno no válidos.';
  if (p.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(p.code_challenge)) return 'Desafío PKCE no válido.';
  return null;
}

export async function autorizar(request, env) {
  if (request.method === 'GET') {
    const url = new URL(request.url);
    const p = { response_type: url.searchParams.get('response_type') || '' };
    for (const k of CAMPOS_AUTORIZACION) p[k] = url.searchParams.get(k) || '';
    if (p.response_type !== 'code') return errorOauth('unsupported_response_type', 'Solo se admite response_type=code.');
    const fallo = await validarAutorizacion(env, p);
    if (fallo) return errorOauth('invalid_request', fallo);
    return paginaLogin(p);
  }
  if (request.method !== 'POST') return new Response('Método no permitido.', { status: 405 });

  const form = await request.formData();
  const p = {};
  for (const k of CAMPOS_AUTORIZACION) p[k] = String(form.get(k) || '');
  const fallo = await validarAutorizacion(env, p);
  if (fallo) return errorOauth('invalid_request', fallo);

  const email = String(form.get('email') || '').slice(0, 200);
  const password = String(form.get('password') || '').slice(0, 200);
  const sesion = await iniciarSesion(env, email, password);
  if (!sesion) return paginaLogin(p, MSG_LOGIN, 401);
  const acceso = await verificarAdmin(sesion.access_token, env);
  if (!acceso.ok) return paginaLogin(p, MSG_LOGIN, 401);

  const codigo = aleatorio(32);
  await env.OAUTH_KV.put('code:' + (await sha256u(codigo)), JSON.stringify({
    client_id: p.client_id, redirect_uri: p.redirect_uri, code_challenge: p.code_challenge,
    user_id: acceso.userId,
    sb_refresh: await cifrar(env, sesion.refresh_token),
    sb_access: await cifrar(env, sesion.access_token),
    sb_access_exp: ahora() + (sesion.expires_in || 3600) - 60,
    exp: ahora() + T_CODIGO
  }), { expirationTtl: T_CODIGO + 60 });

  const destino = new URL(p.redirect_uri);
  destino.searchParams.set('code', codigo);
  if (p.state) destino.searchParams.set('state', p.state);
  return new Response(null, { status: 302, headers: { Location: destino.toString(), 'Cache-Control': 'no-store' } });
}

async function iniciarSesion(env, email, password) {
  if (!email || !password) return null;
  const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  try {
    const r = await fetch(base + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j.access_token && j.refresh_token ? j : null;
  } catch { return null; }
}

// ---------- token ----------
async function emitirTokens(env, datos) {
  const acceso = aleatorio(32), refresco = aleatorio(32);
  const reg = {
    client_id: datos.client_id, user_id: datos.user_id,
    sb_refresh: datos.sb_refresh, sb_access: datos.sb_access, sb_access_exp: datos.sb_access_exp
  };
  await env.OAUTH_KV.put('tok:' + (await sha256u(acceso)), JSON.stringify({ ...reg, exp: ahora() + T_ACCESO }), { expirationTtl: T_ACCESO });
  await env.OAUTH_KV.put('ref:' + (await sha256u(refresco)), JSON.stringify({ ...reg, exp: ahora() + T_REFRESCO }), { expirationTtl: T_REFRESCO });
  return json({ access_token: acceso, token_type: 'Bearer', expires_in: T_ACCESO, refresh_token: refresco, scope: ALCANCE });
}

export async function token(request, env) {
  if (request.method !== 'POST') return new Response('Método no permitido.', { status: 405 });
  const f = await request.formData();
  const tipo = String(f.get('grant_type') || '');

  if (tipo === 'authorization_code') {
    const codigo = String(f.get('code') || '');
    if (!codigo) return errorOauth('invalid_grant', 'Falta el código.');
    const clave = 'code:' + (await sha256u(codigo));
    const reg = await env.OAUTH_KV.get(clave, 'json');
    await env.OAUTH_KV.delete(clave); // un solo uso
    if (!reg || reg.exp < ahora()) return errorOauth('invalid_grant', 'Código caducado o ya usado.');
    if (String(f.get('client_id')) !== reg.client_id) return errorOauth('invalid_grant', 'Cliente no coincide.');
    if (String(f.get('redirect_uri')) !== reg.redirect_uri) return errorOauth('invalid_grant', 'Dirección de retorno no coincide.');
    const verificador = String(f.get('code_verifier') || '');
    if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verificador)) return errorOauth('invalid_grant', 'Verificador PKCE no válido.');
    if ((await sha256u(verificador)) !== reg.code_challenge) return errorOauth('invalid_grant', 'Verificador PKCE no coincide.');
    return emitirTokens(env, reg);
  }

  if (tipo === 'refresh_token') {
    const viejo = String(f.get('refresh_token') || '');
    if (!viejo) return errorOauth('invalid_grant', 'Falta el token de refresco.');
    const clave = 'ref:' + (await sha256u(viejo));
    const reg = await env.OAUTH_KV.get(clave, 'json');
    await env.OAUTH_KV.delete(clave); // rotación
    if (!reg || reg.exp < ahora()) return errorOauth('invalid_grant', 'Token de refresco caducado.');
    if (String(f.get('client_id')) !== reg.client_id) return errorOauth('invalid_grant', 'Cliente no coincide.');
    return emitirTokens(env, reg);
  }

  return errorOauth('unsupported_grant_type', 'Tipo de concesión no soportado.');
}

// ---------- acceso a /mcp ----------
// Devuelve { ok, token, userId } con un token de Supabase vigente, o { ok: false }.
export async function accesoMcp(bearer, env) {
  if (!bearer) return { ok: false };
  const clave = 'tok:' + (await sha256u(bearer));
  const reg = await env.OAUTH_KV.get(clave, 'json');
  if (!reg || reg.exp < ahora()) { await env.OAUTH_KV.delete(clave); return { ok: false }; }

  let sbAccess;
  if (reg.sb_access_exp > ahora()) {
    sbAccess = await descifrar(env, reg.sb_access);
  } else {
    const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
    const r = await fetch(base + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: { apikey: env.SUPABASE_ANON_KEY || '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: await descifrar(env, reg.sb_refresh) })
    }).catch(() => null);
    const j = r && r.ok ? await r.json().catch(() => null) : null;
    if (!j || !j.access_token || !j.refresh_token) { await env.OAUTH_KV.delete(clave); return { ok: false }; }
    sbAccess = j.access_token;
    reg.sb_refresh = await cifrar(env, j.refresh_token);
    reg.sb_access = await cifrar(env, j.access_token);
    reg.sb_access_exp = ahora() + (j.expires_in || 3600) - 60;
    await env.OAUTH_KV.put(clave, JSON.stringify(reg), { expirationTtl: Math.max(60, reg.exp - ahora()) });
  }

  // Se vuelve a comprobar en cada petición: si deja de ser administrador, se corta el acceso.
  const acceso = await verificarAdmin(sbAccess, env);
  if (!acceso.ok) { await env.OAUTH_KV.delete(clave); return { ok: false }; }
  return { ok: true, token: sbAccess, userId: acceso.userId };
}

export function cabeceraDesafio(origen) {
  return `Bearer resource_metadata="${origen}/.well-known/oauth-protected-resource"`;
}
