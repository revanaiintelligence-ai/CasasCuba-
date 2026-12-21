// Acceso de solo lectura a Supabase desde las funciones de Netlify (usa la clave "anon":
// RLS garantiza que solo se ve lo publicado). No se usa nunca la clave service_role.
import CC from '../public/js/shared.js';

export function entorno(env = process.env) {
  return {
    supabaseUrl: (env.SUPABASE_URL || '').replace(/\/+$/, ''),
    anonKey: env.SUPABASE_ANON_KEY || '',
    siteUrl: (env.SITE_URL || env.URL || '').replace(/\/+$/, '')
  };
}

export function origenDe(req, env = process.env) {
  const e = entorno(env);
  if (e.siteUrl) return e.siteUrl;
  return new URL(req.url).origin;
}

// Las claves antiguas "anon" son JWT (empiezan por eyJ) y van también como Bearer;
// las nuevas "publishable" (sb_publishable_...) no son JWT y van solo en "apikey".
export function cabeceras(anonKey) {
  const h = { apikey: anonKey, Accept: 'application/json' };
  if (String(anonKey).startsWith('eyJ')) h.Authorization = `Bearer ${anonKey}`;
  return h;
}

async function rest(env, ruta) {
  const res = await fetch(`${env.supabaseUrl}/rest/v1/${ruta}`, { headers: cabeceras(env.anonKey) });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

export async function obtenerConfig(env) {
  try {
    const filas = await rest(env, 'config?clave=eq.general&select=valor');
    return { ...CC.CONFIG_POR_DEFECTO, ...((filas[0] && filas[0].valor) || {}) };
  } catch {
    return { ...CC.CONFIG_POR_DEFECTO };
  }
}

export async function obtenerPropiedad(env, referencia) {
  const q = new URLSearchParams();
  q.set('select', '*,fotos(path,thumb_path,principal,orden,alt),representante:representantes(nombre,whatsapp)');
  q.set('fotos.order', 'principal.desc,orden.asc');
  q.append('referencia', 'eq.' + referencia);
  q.append('estado', 'in.(' + CC.ESTADOS_PUBLICOS.join(',') + ')');
  q.set('limit', '1');
  const filas = await rest(env, 'propiedades?' + q.toString());
  return filas[0] || null;
}

// Para sitemap: pagina de 1000 en 1000 (límite por defecto de la API)
export async function listarPublicas(env) {
  const todas = [];
  for (let desde = 0; desde < 50000; desde += 1000) {
    const q = new URLSearchParams();
    q.set('select', 'referencia,updated_at,estado,fotos(path,principal,orden)');
    q.set('fotos.order', 'principal.desc,orden.asc');
    q.set('fotos.limit', '1');
    q.append('estado', 'in.(publicado,reservado)');
    q.set('order', 'referencia.asc');
    q.set('limit', '1000');
    q.set('offset', String(desde));
    const lote = await rest(env, 'propiedades?' + q.toString());
    todas.push(...lote);
    if (lote.length < 1000) break;
  }
  return todas;
}

// Alquileres publicados en el mismo municipio (para la ficha). Solo columnas públicas; sin ubicación exacta.
export async function alquileresDelMunicipio(env, municipio, referenciaActual) {
  if (!municipio) return [];
  const q = new URLSearchParams();
  q.set('select', 'referencia,titulo,precio,moneda,zona,municipio,fotos(path,thumb_path,principal,orden)');
  q.set('fotos.order', 'principal.desc,orden.asc');
  q.append('operacion', 'eq.alquiler');
  q.append('municipio', 'eq.' + municipio);
  q.append('referencia', 'neq.' + referenciaActual);
  q.append('estado', 'in.(' + CC.ESTADOS_PUBLICOS.join(',') + ')');
  q.set('order', 'created_at.desc');
  q.set('limit', '6');
  return rest(env, 'propiedades?' + q.toString());
}
