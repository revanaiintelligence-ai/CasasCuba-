// Cloudflare Worker (con recursos estáticos de public/).
// Enruta las rutas dinámicas a las mismas funciones que usa Netlify y sirve el resto desde public/.
import ficha from '../netlify/functions/ficha.mjs';
import sitemap from '../netlify/functions/sitemap.mjs';
import robots from '../netlify/functions/robots.mjs';
import envConfig from '../netlify/functions/env-config.mjs';
import { manejarCliente } from '../lib/cliente-api.mjs';
import { historial, responder } from '../lib/chat-cliente.mjs';

const CABECERAS_GLOBALES = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN'
};

const CSP_ADMIN = "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: blob: https://*.supabase.co https://cdn.jsdelivr.net https://*.tile.openstreetmap.org; connect-src 'self' https://*.supabase.co; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

function cabecerasPara(path) {
  const h = new Headers(CABECERAS_GLOBALES);
  if (path.startsWith('/admin/') || path === '/admin') {
    h.set('X-Robots-Tag', 'noindex, nofollow');
    h.set('Cache-Control', 'no-store');
    h.set('Content-Security-Policy', CSP_ADMIN);
  } else if (path.startsWith('/css/') || path.startsWith('/js/')) {
    h.set('Cache-Control', 'public, max-age=3600');
  }
  return h;
}

function conCabeceras(res, path) {
  const h = new Headers(res.headers);
  for (const [k, v] of cabecerasPara(path)) h.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    let res;

    const m = /^\/(p|propiedad)\/([^/]+)\/?$/.exec(path);
    if (m && path.endsWith('/')) {
      // Una sola dirección por ficha: /p/CC-0001/ redirige a /p/CC-0001.
      url.pathname = path.replace(/\/+$/, '');
      return new Response(null, { status: 301, headers: { Location: url.toString() } });
    }
    if (m) res = await ficha(request, { params: { ref: m[2] } });
    else if (path === '/sitemap.xml') res = await sitemap(request);
    else if (path === '/robots.txt') res = await robots(request);
    else if (path === '/config.js') res = await envConfig();
    else if (path === '/api/cliente/chat' && request.method === 'GET') res = await historial(request, env);
    else if (path === '/api/cliente/chat' && request.method === 'POST') res = await responder(request, env);
    else if (path.startsWith('/api/cliente/')) res = await manejarCliente(request, env);
    else if (path === '/catalogo' || path === '/catalogo/') {
      // Catálogo completo: sirve public/catalogo/index.html (destacadas + listado).
      res = await env.ASSETS.fetch(new Request(new URL('/catalogo/', request.url), request));
    }
    else {
      res = await env.ASSETS.fetch(request);
    }
    return conCabeceras(res, path);
  }
};
