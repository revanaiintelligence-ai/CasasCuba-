// Piezas comunes de las herramientas MCP: consultas con el token del administrador (RLS),
// registro de cambios y propuestas pendientes en KV (caducan y son de un solo uso).
import { cabeceras } from '../data.mjs';

export const T_PENDIENTE = 600;

export function base(env) { return String(env.SUPABASE_URL || '').replace(/\/+$/, ''); }
export const enc = (v) => encodeURIComponent(String(v));

export async function rest(env, token, ruta, opts = {}) {
  const res = await fetch(base(env) + '/rest/v1/' + ruta, {
    method: opts.metodo || 'GET',
    headers: {
      ...cabeceras(env.SUPABASE_ANON_KEY),
      Authorization: 'Bearer ' + token,
      ...(opts.cuerpo !== undefined ? { 'Content-Type': 'application/json', Prefer: 'return=representation' } : {})
    },
    body: opts.cuerpo !== undefined ? JSON.stringify(opts.cuerpo) : undefined
  });
  if (!res.ok) throw new Error('La base de datos no aceptó la operación (' + res.status + ').');
  return res.status === 204 ? [] : res.json();
}

export async function registrarAuditoria(env, token, datos) {
  try {
    await rest(env, token, 'mcp_auditoria', { metodo: 'POST', cuerpo: { ...datos, resultado: 'ok' } });
    return true;
  } catch { return false; }
}

function idPropuesta() {
  const b = new Uint8Array(24); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]);
}

export async function guardarPropuesta(env, acceso, p) {
  const id = idPropuesta();
  const reg = { ...p, userId: acceso.userId, exp: Math.floor(Date.now() / 1000) + T_PENDIENTE };
  await env.OAUTH_KV.put('pend:' + id, JSON.stringify(reg), { expirationTtl: T_PENDIENTE + 60 });
  return {
    id,
    cambio: { campo: p.campo, antes: p.antes, despues: p.despues },
    referencia: p.referencia || null,
    aviso: p.aviso || null,
    instruccion: 'Para guardar este cambio, llame a confirmar_cambio con este id. Caduca en 10 minutos.'
  };
}

// Confirmación de cambios por filas (fotos, solicitudes): comprueba el valor anterior de cada fila,
// aplica los cambios (primero los valores false/anteriores) y registra la auditoría.
export async function confirmarFilas(tabla, p, env, acceso) {
  const ids = [...new Set(p.filas.map((f) => f.id))];
  const actuales = await rest(env, acceso.token, tabla + '?select=id,' + [...new Set(p.filas.map((f) => f.campo))].join(',') + '&id=in.(' + ids.map(enc).join(',') + ')');
  if (actuales.length !== ids.length) throw new Error('Alguna fila ya no existe. Vuelva a proponer el cambio.');
  const mapa = new Map(actuales.map((f) => [f.id, f]));
  for (const f of p.filas) {
    const valor = mapa.get(f.id)[f.campo] ?? null;
    if (JSON.stringify(valor) !== JSON.stringify(f.antes ?? null)) {
      throw new Error('Los datos cambiaron desde la propuesta. Vuelva a proponer el cambio.');
    }
  }
  const orden = [...p.filas].sort((a, b) => (a.valor === true ? 1 : 0) - (b.valor === true ? 1 : 0));
  for (const f of orden) {
    await rest(env, acceso.token, tabla + '?id=eq.' + enc(f.id), { metodo: 'PATCH', cuerpo: { [f.campo]: f.valor } });
  }
  const registrado = await registrarAuditoria(env, acceso.token, { herramienta: p.herramienta, referencia: p.referencia, campo: p.campo, antes: p.antes, despues: p.despues });
  return { guardado: true, referencia: p.referencia, campo: p.campo, filas_cambiadas: orden.length, antes: p.antes, despues: p.despues, registrado };
}
