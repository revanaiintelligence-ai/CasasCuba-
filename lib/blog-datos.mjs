// Lectura pública del blog desde Supabase (clave anon: RLS solo deja ver los artículos publicados).
import { cabeceras } from './data.mjs';

function base(env) { return String(env.SUPABASE_URL || '').replace(/\/+$/, ''); }

async function leer(env, ruta) {
  const res = await fetch(base(env) + '/rest/v1/' + ruta, { headers: cabeceras(env.SUPABASE_ANON_KEY) });
  if (!res.ok) throw new Error('Blog no disponible (' + res.status + ')');
  return res.json();
}

export async function leerArticuloPublico(env, slug) {
  if (!/^[a-z0-9-]{3,120}$/.test(slug)) return null;
  const filas = await leer(env, 'articulos?select=slug,titulo,idioma,meta_descripcion,entradilla,portada_path,portada_alt,cuerpo&estado=eq.publicado&slug=eq.' + encodeURIComponent(slug) + '&limit=1');
  return filas[0] || null;
}

export async function listarPublicados(env) {
  return leer(env, 'articulos?select=slug,titulo,idioma&estado=eq.publicado&order=publicado_at.desc.nullslast&limit=500');
}
