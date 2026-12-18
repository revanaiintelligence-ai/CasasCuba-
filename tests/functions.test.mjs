// Prueba las funciones de Netlify con un Supabase simulado (fetch falso que respeta el estado).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://proyecto.supabase.co';
process.env.SUPABASE_ANON_KEY = 'eyJ.anon.test';
process.env.SITE_URL = 'https://casascuba911.netlify.app';

const BD = [
  { referencia: 'CC-0001', titulo: 'Casa publicada', tipo: 'casa', operacion: 'venta', estado: 'publicado', municipio: 'Playa', precio: 1000, moneda: 'USD', fotos: [], representante: { nombre: 'Rolando', whatsapp: '+53 55661906' } },
  { referencia: 'CC-0002', titulo: 'Borrador', tipo: 'casa', operacion: 'venta', estado: 'borrador', fotos: [] },
  { referencia: 'CC-0003', titulo: 'Vendida', tipo: 'casa', operacion: 'venta', estado: 'vendido', fotos: [] },
  { referencia: 'CC-0004', titulo: 'Retirada', tipo: 'casa', operacion: 'venta', estado: 'retirado', fotos: [] }
];
const peticiones = [];

globalThis.fetch = async (url, init) => {
  const u = new URL(url); peticiones.push({ url: String(url), headers: init && init.headers });
  const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });
  if (u.pathname.endsWith('/rest/v1/config')) return json([{ valor: { agencia_nombre: 'CasasCuba Real Estate', eslogan: 'E', mensaje_whatsapp: '' } }]);
  if (u.pathname.endsWith('/rest/v1/propiedades')) {
    let filas = BD;
    const ref = u.searchParams.get('referencia'); if (ref) filas = filas.filter((p) => 'eq.' + p.referencia === ref);
    const est = u.searchParams.get('estado');
    if (est && est.startsWith('in.(')) { const ok = est.slice(4, -1).split(','); filas = filas.filter((p) => ok.includes(p.estado)); }
    return json(filas);
  }
  return json([], 404);
};

const { default: ficha } = await import('../netlify/functions/ficha.mjs');
const { default: sitemap } = await import('../netlify/functions/sitemap.mjs');
const { default: envConfig } = await import('../netlify/functions/env-config.mjs');

const llamar = (ref) => ficha(new Request('https://x.test/p/' + ref), { params: { ref } });

test('/p/CC-0001 devuelve la ficha publicada con SEO', async () => {
  const r = await llamar('CC-0001');
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /Casa publicada/);
  assert.match(h, /canonical" href="https:\/\/casascuba911\.netlify\.app\/p\/CC-0001"/);
});

test('acepta cc-1 y lo normaliza a CC-0001', async () => {
  assert.equal((await llamar('cc-1')).status, 200);
});

test('borrador y retirada NO se pueden ver; vendida sí tiene ficha (noindex)', async () => {
  assert.equal((await llamar('CC-0002')).status, 404);
  assert.equal((await llamar('CC-0004')).status, 404);
  const v = await llamar('CC-0003');
  assert.equal(v.status, 200);
  assert.match(await v.text(), /noindex/);
});

test('referencia inválida o inexistente → 404 sin consultar a la base de datos con basura', async () => {
  peticiones.length = 0;
  assert.equal((await llamar('XX; drop')).status, 404);
  assert.equal(peticiones.filter((p) => p.url.includes('/propiedades')).length, 0);
  assert.equal((await llamar('CC-9999')).status, 404);
});

test('las funciones usan solo la clave anon', async () => {
  await llamar('CC-0001');
  for (const p of peticiones) assert.match(p.headers.Authorization, /eyJ\.anon\.test/);
});

test('sitemap solo lista publicadas/reservadas', async () => {
  const r = await sitemap(new Request('https://x.test/sitemap.xml'));
  const x = await r.text();
  assert.match(x, /CC-0001/);
  assert.ok(!x.includes('CC-0002') && !x.includes('CC-0003') && !x.includes('CC-0004'));
  assert.match(r.headers.get('content-type'), /xml/);
});

test('/config.js expone solo URL, clave anon y sitio', async () => {
  const t = await (await envConfig()).text();
  assert.match(t, /window\.CC_ENV=/);
  assert.match(t, /eyJ\.anon\.test/);
  assert.ok(!/service_role/i.test(t));
});

test('claves nuevas sb_publishable_ se envían solo como apikey', async () => {
  const { cabeceras } = await import('../lib/data.mjs');
  assert.deepEqual(Object.keys(cabeceras('sb_publishable_abc')).sort(), ['Accept', 'apikey']);
  assert.ok(cabeceras('eyJhbGciOi').Authorization);
});
