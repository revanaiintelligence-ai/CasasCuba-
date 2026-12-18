// Cloudflare Pages: /config.js (variables públicas de Supabase para el navegador)
import handler from '../netlify/functions/env-config.mjs';
export async function onRequest() { return handler(); }
