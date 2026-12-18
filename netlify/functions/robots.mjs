import { origenDe } from '../../lib/data.mjs';

export function construirRobots(origin) {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    '',
    '# Buscadores y sistemas de IA: se permite leer el catálogo público',
    'User-agent: GPTBot',
    'Allow: /',
    'Disallow: /admin/',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    'Disallow: /admin/',
    'User-agent: ChatGPT-User',
    'Allow: /',
    'Disallow: /admin/',
    'User-agent: PerplexityBot',
    'Allow: /',
    'Disallow: /admin/',
    'User-agent: Google-Extended',
    'Allow: /',
    'Disallow: /admin/',
    '',
    `Sitemap: ${origin.replace(/\/+$/, '')}/sitemap.xml`,
    ''
  ].join('\n');
}

export default async (req) =>
  new Response(construirRobots(origenDe(req)), {
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' }
  });

export const config = { path: '/robots.txt' };
