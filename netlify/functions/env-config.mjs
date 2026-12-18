// /config.js — entrega al navegador SOLO datos públicos (URL de Supabase y clave "anon").
// La clave anon es pública por diseño; la seguridad la dan las políticas RLS de la base de datos.
// NUNCA pongas aquí la clave service_role.
import { entorno } from '../../lib/data.mjs';

export default async () => {
  const e = entorno();
  const cuerpo = 'window.CC_ENV=' + JSON.stringify({
    supabaseUrl: e.supabaseUrl,
    anonKey: e.anonKey,
    siteUrl: e.siteUrl
  }).replace(/</g, '\\u003c') + ';';
  return new Response(cuerpo, {
    headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' }
  });
};

export const config = { path: '/config.js' };
