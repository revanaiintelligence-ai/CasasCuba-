// Cloudflare Pages: /sitemap.xml
import handler from '../netlify/functions/sitemap.mjs';
export async function onRequest(context) { return handler(context.request); }
