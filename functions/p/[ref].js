// Cloudflare Pages: /p/CC-0001 → misma lógica que la función de Netlify (ficha).
import handler from '../../netlify/functions/ficha.mjs';
export async function onRequest(context) {
  return handler(context.request, { params: { ref: context.params.ref } });
}
