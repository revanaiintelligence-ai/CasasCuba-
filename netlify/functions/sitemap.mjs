// /sitemap.xml automático: inicio + todas las fichas publicadas/reservadas.
import CC from '../../public/js/shared.js';
import { entorno, origenDe, listarPublicas } from '../../lib/data.mjs';

export function construirSitemap(origin, propiedades, supabaseUrl) {
  const esc = CC.escapeHtml;
  const base = origin.replace(/\/+$/, '');
  const filas = [
    `<url><loc>${esc(base + '/')}</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`
  ];
  for (const p of propiedades) {
    const loc = CC.enlacePropiedad(base, p.referencia);
    const foto = p.fotos && p.fotos[0] ? CC.fotoUrl(supabaseUrl, p.fotos[0].path) : '';
    const lastmod = p.updated_at ? `<lastmod>${esc(new Date(p.updated_at).toISOString())}</lastmod>` : '';
    filas.push(
      `<url><loc>${esc(loc)}</loc>${lastmod}<changefreq>weekly</changefreq><priority>0.8</priority>` +
      (foto ? `<image:image><image:loc>${esc(foto)}</image:loc></image:image>` : '') +
      '</url>'
    );
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    filas.join('\n') + '\n</urlset>\n';
}

export default async (req) => {
  const env = entorno();
  const origin = origenDe(req);
  let props = [];
  try {
    if (env.supabaseUrl && env.anonKey) props = await listarPublicas(env);
  } catch (err) {
    console.error('sitemap:', err.message);
  }
  return new Response(construirSitemap(origin, props, env.supabaseUrl), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=0, must-revalidate',
      'netlify-cdn-cache-control': 'public, s-maxage=600, stale-while-revalidate=3600'
    }
  });
};

export const config = { path: '/sitemap.xml' };
