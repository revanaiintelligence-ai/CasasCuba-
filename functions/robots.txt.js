// Cloudflare Pages: /robots.txt
import handler from '../netlify/functions/robots.mjs';
export async function onRequest(context) { return handler(context.request); }
