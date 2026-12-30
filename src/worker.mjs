// Cloudflare Worker (con recursos estáticos de public/).
// Enruta las rutas dinámicas a las mismas funciones que usa Netlify y sirve el resto desde public/.
import ficha from '../netlify/functions/ficha.mjs';
import sitemap from '../netlify/functions/sitemap.mjs';
import robots from '../netlify/functions/robots.mjs';
import envConfig from '../netlify/functions/env-config.mjs';
import { manejarCliente } from '../lib/cliente-api.mjs';
import { historial, responder, reiniciarChat } from '../lib/chat-cliente.mjs';
import { extraerBearer } from '../lib/mcp/auth.mjs';
import { visitasAdmin } from '../lib/visitas.mjs';
import { atenderMcp } from '../lib/mcp/servidor.mjs';
import { inyectarIndice, inyectarArticulo } from '../public/js/blog-core.mjs';
import { leerArticuloPublico, listarPublicados } from '../lib/blog-datos.mjs';
import { accesoMcp, cabeceraDesafio, metadatosRecurso, metadatosServidor, registrar, autorizar, token as tokenOauth } from '../lib/mcp/oauth.mjs';

const CABECERAS_GLOBALES = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN'
};

// Los archivos .html de la carpeta pública responden 307 a su dirección sin extensión.
// Se sigue esa redirección para leer una plantilla; devuelve null si no se puede leer.
async function leerEstatico(env, url, request, ruta) {
  let r = await env.ASSETS.fetch(new Request(new URL(ruta, url), request));
  if (r.status >= 300 && r.status < 400) {
    const destino = r.headers.get('Location') || ruta.replace(/\.html$/, '');
    r = await env.ASSETS.fetch(new Request(new URL(destino, url), request));
  }
  return r.status === 200 ? r.text() : null;
}

function json(obj) {
  return new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}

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

    // Sesión de cliente: no puede entrar al panel de administración ni a sus solicitudes.
    if ((path === '/admin' || path.startsWith('/admin/')) && /(?:^|;\s*)cc_cliente=/.test(request.headers.get('cookie') || '')) {
      return new Response('<!DOCTYPE html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acceso denegado</title><body style="font-family:sans-serif;background:#121212;color:#f4f1ea;padding:24px"><h1>Acceso denegado</h1><p>Esta página es solo para el administrador de CasasCuba.</p><p><a style="color:#c9a646" href="/">Volver a la portada</a></p></body></html>', { status: 403, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
    }

    // OAuth y servidor MCP (solo administradores con sesión de Supabase Auth).
    if (path === '/.well-known/oauth-protected-resource' || path === '/.well-known/oauth-protected-resource/mcp') {
      res = json(metadatosRecurso(url.origin));
      return conCabeceras(res, path);
    }
    if (path === '/.well-known/oauth-authorization-server') {
      return conCabeceras(json(metadatosServidor(url.origin)), path);
    }
    if (path === '/oauth/register') return conCabeceras(await registrar(request, env), path);
    if (path === '/oauth/authorize') return conCabeceras(await autorizar(request, env), path);
    if (path === '/oauth/token') return conCabeceras(await tokenOauth(request, env), path);
    if (path === '/mcp') {
      const acceso = await accesoMcp(extraerBearer(request), env);
      if (!acceso.ok) {
        return conCabeceras(new Response(JSON.stringify({ error: 'No autorizado.' }), { status: 401, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'WWW-Authenticate': cabeceraDesafio(url.origin) } }), path);
      }
      return conCabeceras(await atenderMcp(request, env, acceso), path);
    }

    // Blog: los artículos salen de la base de datos (solo publicados). Mismas direcciones que antes.
    if (path === '/blog' || path === '/blog/' || path === '/blog/index.html') {
      const shell = await leerEstatico(env, url, request, '/_plantilla-indice.html');
      if (!shell) return env.ASSETS.fetch(new Request(new URL('/blog/', url), request));
      let cuerpo = shell;
      try { const lista = await listarPublicados(env); if (lista.length) cuerpo = inyectarIndice(shell, lista); } catch (e) { console.warn('blog indice', e.message); }
      return conCabeceras(new Response(cuerpo, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } }), path);
    }
    const mb = /^\/blog\/([a-z0-9-]{3,120})\/?$/.exec(path);
    if (mb) {
      let a = null;
      try { a = await leerArticuloPublico(env, mb[1]); } catch (e) { console.warn('blog articulo', e.message); }
      if (!a) {
        // Transición: mientras un artículo no esté en la base de datos, se sirve su página estática original.
        const estatica = await env.ASSETS.fetch(new Request(new URL('/blog/' + mb[1] + '/', url), request));
        if (estatica.status === 200) return conCabeceras(new Response(estatica.body, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } }), path);
        const nf = await env.ASSETS.fetch(new Request(new URL('/404.html', url), request));
        return conCabeceras(new Response(nf.body, { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }), path);
      }
      const shell = await leerEstatico(env, url, request, '/_plantilla-articulo.html');
      const pagina = (shell && inyectarArticulo(shell, a, { base: env.SUPABASE_URL, url: url.origin + '/blog/' + a.slug + '/' })) || shell;
      if (!pagina) return env.ASSETS.fetch(new Request(new URL('/blog/' + mb[1] + '/', url), request));
      return conCabeceras(new Response(pagina, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } }), path);
    }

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
    else if (path === '/api/cliente/chat/reiniciar' && request.method === 'POST') res = await reiniciarChat(request, env);
    else if (path === '/api/cliente/chat' && request.method === 'GET') res = await historial(request, env);
    else if (path === '/api/cliente/chat' && request.method === 'POST') {
      // Diagnóstico: si el chat falla fuera de control, se registra el error real y se devuelve al cliente.
      try { res = await responder(request, env); }
      catch (err) {
        console.error('chat responder', err && err.stack ? err.stack : String(err));
        res = new Response(JSON.stringify({ error: 'No se pudo enviar. Inténtelo de nuevo.', detalle: String(err && err.message || err).slice(0, 300) }), { status: 500, headers: { 'content-type': 'application/json; charset=utf-8' } });
      }
    }
    else if (path.startsWith('/api/cliente/')) res = await manejarCliente(request, env);
    else if (path === '/api/visitas' && request.method === 'GET') res = await visitasAdmin(request, env);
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
