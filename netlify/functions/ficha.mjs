// Ruta pública de cada propiedad: /p/CC-0001  (y /propiedad/CC-0001)
// Genera el HTML en el servidor para que WhatsApp, Facebook, Google y los sistemas de IA
// lean título, foto, precio y datos estructurados sin ejecutar JavaScript.
import CC from '../../public/js/shared.js';
import { entorno, origenDe, obtenerConfig, obtenerPropiedad, alquileresDelMunicipio } from '../../lib/data.mjs';
import { renderFicha, renderNoEncontrada } from '../../lib/ficha.mjs';

const HTML = { 'content-type': 'text/html; charset=utf-8' };

export default async (req, context) => {
  const env = entorno();
  const origin = origenDe(req);

  if (!env.supabaseUrl || !env.anonKey) {
    return new Response('Falta configurar SUPABASE_URL y SUPABASE_ANON_KEY en Netlify.', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }

  let ref = decodeURIComponent((context.params && context.params.ref) || '').toUpperCase().trim();
  // Acepta "cc-1" o "CC-0001": normaliza a CC-0001
  const m = /^CC-?(\d{1,8})$/.exec(ref);
  if (m) ref = 'CC-' + m[1].padStart(4, '0');
  const cfg = await obtenerConfig(env);

  if (!CC.referenciaValida(ref)) {
    return new Response(renderNoEncontrada({ cfg, origin }), { status: 404, headers: HTML });
  }

  let p;
  try {
    p = await obtenerPropiedad(env, ref);
  } catch (err) {
    console.error('ficha:', err.message);
    return new Response('Servicio temporalmente no disponible. Inténtalo de nuevo en un momento.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '30' } });
  }

  if (!p) {
    return new Response(renderNoEncontrada({ cfg, origin }), { status: 404, headers: { ...HTML, 'cache-control': 'public, max-age=0, must-revalidate' } });
  }

  const url = new URL(req.url);
  const print = url.searchParams.get('imprimir') === '1';
  // Si falla, la ficha se muestra igual, sin la lista de alquileres.
  let alquileres = [];
  try {
    alquileres = await alquileresDelMunicipio(env, p.municipio, p.referencia);
  } catch (err) {
    console.error('alquileres:', err.message);
  }
  const html = renderFicha({ p, cfg, origin, supabaseUrl: env.supabaseUrl, print, alquileres });

  return new Response(html, {
    status: 200,
    headers: {
      ...HTML,
      // Navegador: siempre revalida. CDN de Netlify: 60 s (los cambios se ven en ≤ 1 minuto).
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, s-maxage=60, stale-while-revalidate=300'
    }
  });
};

export const config = { path: ['/p/:ref', '/propiedad/:ref'] };
