import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rangoDias, interpretar, consultarVisitas, visitasAdmin } from '../lib/visitas.mjs';

const respuesta = {
  data: { viewer: { accounts: [{
    diario: [
      { count: 5, dimensions: { date: '2026-12-25' } },
      { count: 9, dimensions: { date: '2026-12-24' } }
    ],
    origen: [
      { count: 6, dimensions: { refererHost: 'facebook.com' } },
      { count: 3, dimensions: { refererHost: '' } }
    ],
    pais: [{ count: 8, dimensions: { countryName: 'Cuba' } }]
  }] } },
  errors: null
};

test('rangoDias limita el número de días entre 1 y 90', () => {
  assert.equal(rangoDias('-5').dias, 1);
  assert.equal(rangoDias('500').dias, 90);
  assert.equal(rangoDias(undefined).dias, 30);
  assert.equal(rangoDias('7').dias, 7);
});

test('interpretar ordena por fecha, suma el total y etiqueta el tráfico directo', () => {
  const d = interpretar(respuesta.data);
  assert.equal(d.total, 14);
  assert.deepEqual(d.diario.map((x) => x.fecha), ['2026-12-24', '2026-12-25']);
  assert.equal(d.origenes[1].fuente, '(directo)');
  assert.equal(d.paises[0].pais, 'Cuba');
});

test('interpretar devuelve null si falta la cuenta', () => {
  assert.equal(interpretar({ viewer: { accounts: [] } }), null);
});

test('consultarVisitas sin token no llama a la red', async () => {
  let llamadas = 0;
  const r = await consultarVisitas({}, 7, async () => { llamadas++; });
  assert.equal(r.error, 'configuracion');
  assert.equal(llamadas, 0);
});

test('consultarVisitas envía el token y la consulta a Cloudflare', async () => {
  let enviado = null;
  const fetchFn = async (url, init) => {
    enviado = { url, init };
    return new Response(JSON.stringify(respuesta), { status: 200 });
  };
  const r = await consultarVisitas({ CF_ANALYTICS_TOKEN: 'tok-secreto' }, 30, fetchFn);
  assert.equal(enviado.url, 'https://api.cloudflare.com/client/v4/graphql');
  assert.equal(enviado.init.headers.Authorization, 'Bearer tok-secreto');
  assert.match(JSON.parse(enviado.init.body).query, /siteTag: "0c7bc22ad8f446538e1b28db09582a5a"/);
  assert.equal(r.total, 14);
  assert.equal(r.rango.dias, 30);
});

test('consultarVisitas informa error si Cloudflare responde con errores', async () => {
  const fetchFn = async () => new Response(JSON.stringify({ data: null, errors: [{ message: 'x' }] }), { status: 200 });
  const r = await consultarVisitas({ CF_ANALYTICS_TOKEN: 'tok' }, 7, fetchFn);
  assert.equal(r.error, 'cloudflare');
});

test('visitasAdmin rechaza peticiones sin sesión de administradora', async () => {
  const req = new Request('https://x.test/api/visitas?dias=7');
  const r = await visitasAdmin(req, { SUPABASE_URL: 'https://s.test', SUPABASE_ANON_KEY: 'k', CF_ANALYTICS_TOKEN: 't' });
  assert.equal(r.status, 401);
  const cuerpo = await r.json();
  assert.equal(cuerpo.error, 'no_autorizado');
});
