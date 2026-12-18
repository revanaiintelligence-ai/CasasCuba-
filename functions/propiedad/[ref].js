// Cloudflare Pages: /propiedad/CC-0001 → misma ficha que /p/CC-0001.
import handler from '../../netlify/functions/ficha.mjs';
export async function onRequest(context) {
  return handler(context.request, { params: { ref: context.params.ref } });
}
