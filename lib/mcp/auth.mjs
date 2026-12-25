// Acceso al MCP: solo usuarios de Supabase Auth que estén en la tabla admins (is_admin()).
// Se usa el propio token del administrador, así RLS sigue aplicando. Nunca se usa service_role.

export async function verificarAdmin(token, env) {
  if (!token || typeof token !== 'string' || token.length < 20 || token.length > 4096) {
    return { ok: false, motivo: 'sin_token' };
  }
  const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const anon = env.SUPABASE_ANON_KEY || '';
  if (!base || !anon) return { ok: false, motivo: 'configuracion' };
  const cab = { apikey: anon, Authorization: 'Bearer ' + token };

  try {
    // 1) El token debe ser una sesión válida de Supabase Auth.
    const u = await fetch(base + '/auth/v1/user', { headers: cab });
    if (!u.ok) return { ok: false, motivo: 'token_invalido' };
    const usuario = await u.json();
    if (!usuario || !usuario.id) return { ok: false, motivo: 'token_invalido' };

    // 2) El usuario debe ser administrador según la propia base de datos.
    const r = await fetch(base + '/rest/v1/rpc/is_admin', {
      method: 'POST',
      headers: { ...cab, 'Content-Type': 'application/json' },
      body: '{}'
    });
    if (!r.ok) return { ok: false, motivo: 'comprobacion' };
    const esAdmin = await r.json();
    if (esAdmin !== true) return { ok: false, motivo: 'no_admin' };
    return { ok: true, token, userId: usuario.id };
  } catch {
    return { ok: false, motivo: 'comprobacion' };
  }
}

export function extraerBearer(request) {
  const h = request.headers.get('authorization') || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : '';
}
