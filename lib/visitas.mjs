// Analítica del sitio para el panel de administración.
// Lee Cloudflare Web Analytics (GraphQL) con el token de solo lectura CF_ANALYTICS_TOKEN.
// Solo administradoras (verificarAdmin); el token nunca sale del Worker.

import { verificarAdmin, extraerBearer } from './mcp/auth.mjs';

export const CUENTA = 'c4e5c1719d34e6d1c975472ed98c0aa8';
export const SITIO = '0c7bc22ad8f446538e1b28db09582a5a';
const ENDPOINT = 'https://api.cloudflare.com/client/v4/graphql';

// Rango en días (1 a 90, 30 por defecto). Termina ahora y empieza al inicio del día UTC más antiguo.
export function rangoDias(dias) {
  const n = Math.min(90, Math.max(1, parseInt(dias, 10) || 30));
  const hasta = new Date();
  const inicio = new Date(Date.UTC(hasta.getUTCFullYear(), hasta.getUTCMonth(), hasta.getUTCDate() - (n - 1)));
  return { dias: n, desde: inicio.toISOString(), hasta: hasta.toISOString() };
}

function consulta(rango) {
  const filtro = `{siteTag: "${SITIO}", datetime_geq: "${rango.desde}", datetime_lt: "${rango.hasta}"}`;
  const campo = (alias, dimension, limite) =>
    `${alias}: rumPageloadEventsAdaptiveGroups(filter: ${filtro}, limit: ${limite}, orderBy: [count_DESC]) { count dimensions { ${dimension} } }`;
  return `query { viewer { accounts(filter: {accountTag: "${CUENTA}"}) { ` +
    campo('diario', 'date', 500) + ' ' +
    campo('origen', 'refererHost', 20) + ' ' +
    campo('pais', 'countryName', 20) + ' ' +
    campo('paginas', 'requestPath', 20) +
    ' } } }';
}

// Convierte la respuesta de Cloudflare en datos simples para la gráfica y las tablas.
export function interpretar(data) {
  const cuenta = data && data.viewer && data.viewer.accounts && data.viewer.accounts[0];
  if (!cuenta) return null;
  const diario = (cuenta.diario || [])
    .map((f) => ({ fecha: f.dimensions.date, visitas: f.count }))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  const origenes = (cuenta.origen || []).map((f) => ({ fuente: f.dimensions.refererHost || '(directo)', visitas: f.count }));
  const paises = (cuenta.pais || []).map((f) => ({ pais: f.dimensions.countryName || '(desconocido)', visitas: f.count }));
  const paginas = (cuenta.paginas || []).map((f) => ({ pagina: f.dimensions.requestPath || '/', visitas: f.count }));
  const total = diario.reduce((s, d) => s + d.visitas, 0);
  return { total, diario, origenes, paises, paginas };
}

// Llama a Cloudflare. fetchFn se puede sustituir en las pruebas.
export async function consultarVisitas(env, dias, fetchFn = fetch) {
  const token = env.CF_ANALYTICS_TOKEN;
  if (!token) return { error: 'configuracion' };
  const rango = rangoDias(dias);
  let r;
  try {
    r = await fetchFn(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: consulta(rango) })
    });
  } catch {
    return { error: 'cloudflare' };
  }
  if (!r.ok) return { error: 'cloudflare' };
  const j = await r.json().catch(() => null);
  if (!j || (j.errors && j.errors.length)) return { error: 'cloudflare' };
  const datos = interpretar(j.data);
  if (!datos) return { error: 'cloudflare' };
  return { ...datos, rango };
}

// Manejador de GET /api/visitas: exige sesión de administradora.
export async function visitasAdmin(request, env, fetchFn = fetch) {
  const cab = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  const acceso = await verificarAdmin(extraerBearer(request), env);
  if (!acceso.ok) return new Response(JSON.stringify({ error: 'no_autorizado' }), { status: 401, headers: cab });
  const dias = new URL(request.url).searchParams.get('dias');
  const datos = await consultarVisitas(env, dias, fetchFn);
  const estado = datos.error === 'configuracion' ? 503 : datos.error ? 502 : 200;
  return new Response(JSON.stringify(datos), { status: estado, headers: cab });
}
