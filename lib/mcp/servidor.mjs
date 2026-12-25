// Servidor MCP (Streamable HTTP, respuesta JSON) escrito sin dependencias externas.
// Solo acepta POST con JSON-RPC 2.0 y un token de administrador (ver auth.mjs).
import { DEFINICIONES, ejecutar } from './herramientas.mjs';

const VERSIONES = ['2025-06-18', '2025-03-26'];
const JSON_CAB = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };

function rpc(id, resultado) { return { jsonrpc: '2.0', id, result: resultado }; }
function rpcError(id, codigo, mensaje) { return { jsonrpc: '2.0', id: id ?? null, error: { code: codigo, message: mensaje } }; }

function respuesta(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: JSON_CAB });
}

async function despachar(msg, env, acceso) {
  const { id, method, params } = msg;
  switch (method) {
    case 'initialize': {
      const pedida = params && params.protocolVersion;
      return rpc(id, {
        protocolVersion: VERSIONES.includes(pedida) ? pedida : VERSIONES[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'casascuba', version: '1.0.0' },
        instructions: 'Catálogo de CasasCuba. Lectura libre; los cambios se proponen primero y se guardan solo con confirmar_cambio.'
      });
    }
    case 'ping': return rpc(id, {});
    case 'tools/list': return rpc(id, { tools: DEFINICIONES });
    case 'tools/call': {
      const nombre = params && params.name;
      if (!DEFINICIONES.some((d) => d.name === nombre)) return rpcError(id, -32602, 'Herramienta no disponible.');
      try {
        const datos = await ejecutar(nombre, params.arguments, env, acceso);
        // Una herramienta puede añadir imágenes (__bloques) además del texto JSON.
        const { __bloques, ...texto } = datos || {};
        const contenido = [{ type: 'text', text: JSON.stringify(texto, null, 2) }, ...(Array.isArray(__bloques) ? __bloques : [])];
        return rpc(id, { content: contenido, isError: false });
      } catch (e) {
        return rpc(id, { content: [{ type: 'text', text: e.message || 'Error.' }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, 'Método no soportado.');
  }
}

// Procesa una petición HTTP ya autenticada.
export async function atenderMcp(request, env, acceso) {
  if (request.method !== 'POST') {
    return new Response('Método no permitido.', { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } });
  }
  let cuerpo;
  try { cuerpo = await request.json(); } catch { return respuesta(rpcError(null, -32700, 'JSON no válido.'), 400); }
  if (Array.isArray(cuerpo)) return respuesta(rpcError(null, -32600, 'Lotes no soportados.'), 400);
  if (!cuerpo || cuerpo.jsonrpc !== '2.0' || typeof cuerpo.method !== 'string') {
    return respuesta(rpcError(cuerpo && cuerpo.id, -32600, 'Petición no válida.'), 400);
  }
  // Notificaciones (sin id): no llevan respuesta.
  if (cuerpo.id === undefined) return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  return respuesta(await despachar(cuerpo, env, acceso));
}
