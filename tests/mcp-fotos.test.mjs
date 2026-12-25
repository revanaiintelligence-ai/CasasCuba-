import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejecutar } from '../lib/mcp/herramientas.mjs';
import { evaluarFotos } from '../lib/mcp/fotos.mjs';
import { atenderMcp } from '../lib/mcp/servidor.mjs';

const SB = 'https://proyecto.supabase.co';
const KV_ENV = () => ({ SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test', OAUTH_KV: new KVMem() });
const ACCESO = { token: 'a'.repeat(40), userId: 'u-1' };

class KVMem { constructor() { this.m = new Map(); } async get(k, t) { if (!this.m.has(k)) return null; const v = this.m.get(k); return t === 'json' ? JSON.parse(v) : v; } async put(k, v) { this.m.set(k, String(v)); } async delete(k) { this.m.delete(k); } }

const FOTOS_INICIALES = [
  { id: 'foto-1', propiedad_id: 'p1', orden: 0, principal: true, alt: null, path: 'p1/1.jpg', thumb_path: 'p1/1_t.jpg', analisis: { brillo: 120, nitidez: 300, hash: 'ffff0000ffff0000' } },
  { id: 'foto-2', propiedad_id: 'p1', orden: 1, principal: false, alt: 'Fachada', path: 'p1/2.jpg', thumb_path: 'p1/2_t.jpg', analisis: { brillo: 30, nitidez: 500, hash: '0000ffff0000ffff' } },
  { id: 'foto-3', propiedad_id: 'p1', orden: 2, principal: false, alt: null, path: 'p1/3.jpg', thumb_path: 'p1/3_t.jpg', analisis: { brillo: 130, nitidez: 50, hash: '1234567890abcdef' } },
  { id: 'foto-4', propiedad_id: 'p1', orden: 3, principal: false, alt: null, path: 'p1/4.jpg', thumb_path: 'p1/4_t.jpg', analisis: { brillo: 125, nitidez: 420, hash: 'ffff0000ffff0001' } },
  { id: 'foto-5', propiedad_id: 'p1', orden: 4, principal: false, alt: null, path: 'p1/5.jpg', thumb_path: 'p1/5_t.jpg', analisis: null },
  { id: 'foto-6', propiedad_id: 'p1', orden: 5, principal: false, alt: null, path: 'p1/6.jpg', thumb_path: 'p1/6_t.jpg', analisis: { brillo: 140, nitidez: 380, hash: 'a5a5a5a5a5a5a5a5' } }
];

// Supabase simulado para propiedades, fotos y auditoría, más la miniatura pública.
function crearDb(fotos = FOTOS_INICIALES) {
  const db = {
    propiedades: [{ id: 'p1', referencia: 'CC-0001', titulo: 'Casa en Miramar' }],
    fotos: structuredClone(fotos), llamadas: [], imagen: new Uint8Array([255, 216, 255, 217])
  };
  db.fetch = async (url, opts = {}) => {
    const u = new URL(String(url));
    const m = opts.method || 'GET';
    db.llamadas.push({ url: u.pathname + u.search, metodo: m, cuerpo: opts.body });
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (u.pathname.includes('/storage/v1/object/public/fotos/')) return new Response(db.imagen, { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    if (u.pathname.endsWith('/rest/v1/mcp_auditoria')) return json([{ id: 1 }], 201);
    const tabla = u.pathname.split('/rest/v1/')[1];
    if (tabla === 'propiedades') {
      let res = db.propiedades.slice();
      for (const [k, v] of u.searchParams) {
        if (k === 'referencia' && v.startsWith('eq.')) res = res.filter((x) => x.referencia === v.slice(3));
        if (k === 'id' && v.startsWith('eq.')) res = res.filter((x) => x.id === v.slice(3));
      }
      return json(u.searchParams.get('limit') === '1' ? res.slice(0, 1) : res);
    }
    if (tabla === 'fotos') {
      if (m === 'PATCH') {
        const f = db.fotos.find((x) => x.id === u.searchParams.get('id').slice(3));
        if (f) Object.assign(f, JSON.parse(opts.body));
        return json(f ? [f] : [], 200);
      }
      let res = db.fotos.slice();
      for (const [k, v] of u.searchParams) {
        if (k === 'propiedad_id' && v.startsWith('eq.')) res = res.filter((x) => x.propiedad_id === v.slice(3));
        if (k === 'id' && v.startsWith('eq.')) res = res.filter((x) => x.id === v.slice(3));
        if (k === 'id' && v.startsWith('in.(')) { const ids = v.slice(4, -1).split(','); res = res.filter((x) => ids.includes(x.id)); }
      }
      res.sort((a, b) => a.orden - b.orden);
      return json(u.searchParams.get('limit') === '1' ? res.slice(0, 1) : res);
    }
    return json([], 404);
  };
  return db;
}

async function conDb(db, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = db.fetch;
  try { return await fn(); } finally { globalThis.fetch = original; }
}

test('evaluarFotos marca oscuras, borrosas, parecidas y sin analizar', () => {
  const r = evaluarFotos(FOTOS_INICIALES);
  const por = Object.fromEntries(r.map((x) => [x.id, x]));
  assert.equal(por['foto-1'].estado, 'ok');
  assert.ok(por['foto-2'].problemas.includes('oscura'));
  assert.ok(por['foto-3'].problemas.includes('borrosa'));
  assert.ok(por['foto-4'].problemas.some((t) => t.startsWith('parecida')));
  assert.equal(por['foto-5'].estado, 'sin_analizar');
  assert.equal(por['foto-6'].estado, 'ok');
});

test('ver_fotos lista fotos con enlaces públicos y sin escribir nada', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('ver_fotos', { referencia: 'CC-0001' }, KV_ENV(), ACCESO);
    assert.equal(r.total, 6);
    assert.equal(r.fotos[0].miniatura, SB + '/storage/v1/object/public/fotos/p1/1_t.jpg');
    assert.equal(r.fotos[0].completa, SB + '/storage/v1/object/public/fotos/p1/1.jpg');
    assert.ok(!db.llamadas.some((c) => c.metodo !== 'GET' && !c.url.includes('mcp_auditoria')));
  });
});

test('elegir_portada propone la más nítida que pasa la revisión y confirmar la aplica con auditoría', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const env = KV_ENV();
    const prop = await ejecutar('elegir_portada', { referencia: 'CC-0001' }, env, ACCESO);
    assert.equal(prop.cambio.antes, 'foto-1');
    assert.equal(prop.cambio.despues, 'foto-6');
    assert.equal(db.fotos.find((f) => f.id === 'foto-1').principal, true, 'la propuesta no escribe');

    const ok = await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    assert.equal(ok.guardado, true);
    assert.equal(db.fotos.find((f) => f.id === 'foto-1').principal, false);
    assert.equal(db.fotos.find((f) => f.id === 'foto-6').principal, true);
    const patches = db.llamadas.filter((c) => c.metodo === 'PATCH').map((c) => c.url);
    assert.ok(patches[0].includes('foto-1'), 'primero se quita la portada anterior');
    assert.ok(db.llamadas.some((c) => c.url.includes('mcp_auditoria')));
  });
});

test('confirmar_cambio no aplica si la portada cambió desde la propuesta', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const env = KV_ENV();
    const prop = await ejecutar('elegir_portada', { referencia: 'CC-0001' }, env, ACCESO);
    db.fotos.find((f) => f.id === 'foto-1').principal = false;
    await assert.rejects(() => ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO), /cambiaron/);
    assert.equal(db.fotos.find((f) => f.id === 'foto-6').principal, false);
  });
});

test('ordenar_fotos exige todos los ids de la propiedad', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    await assert.rejects(() => ejecutar('ordenar_fotos', { referencia: 'CC-0001', ids: ['foto-1', 'foto-2'] }, KV_ENV(), ACCESO), /exactamente todas/);
  });
});

test('ordenar_fotos propone el nuevo orden y confirmar lo guarda', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const env = KV_ENV();
    const ids = [...FOTOS_INICIALES].reverse().map((f) => f.id);
    const prop = await ejecutar('ordenar_fotos', { referencia: 'CC-0001', ids }, env, ACCESO);
    assert.equal(prop.cambio.campo, 'orden');
    assert.equal(db.fotos.find((f) => f.id === 'foto-6').orden, 5, 'la propuesta no escribe');
    await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    assert.equal(db.fotos.find((f) => f.id === 'foto-6').orden, 0);
    assert.equal(db.fotos.find((f) => f.id === 'foto-1').orden, 5);
  });
});

test('describir_foto sin alt devuelve la miniatura como imagen', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('describir_foto', { id: 'foto-1' }, KV_ENV(), ACCESO);
    assert.equal(r.referencia, 'CC-0001');
    assert.equal(r.__bloques[0].type, 'image');
    assert.equal(r.__bloques[0].mimeType, 'image/jpeg');
    assert.equal(r.__bloques[0].data, btoa(String.fromCharCode(255, 216, 255, 217)));
  });
});

test('describir_foto con alt propone el texto y confirmar lo guarda', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const env = KV_ENV();
    const prop = await ejecutar('describir_foto', { id: 'foto-1', alt: 'Salón con ventanal hacia el jardín' }, env, ACCESO);
    assert.equal(prop.cambio.despues, 'Salón con ventanal hacia el jardín');
    assert.equal(db.fotos.find((f) => f.id === 'foto-1').alt, null);
    await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    assert.equal(db.fotos.find((f) => f.id === 'foto-1').alt, 'Salón con ventanal hacia el jardín');
  });
});

test('describir_foto rechaza un texto alternativo demasiado corto', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    await assert.rejects(() => ejecutar('describir_foto', { id: 'foto-1', alt: 'sí' }, KV_ENV(), ACCESO), /entre 5 y 250/);
  });
});

test('el servidor envía la imagen como bloque de contenido y no el campo interno', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const peticion = new Request('https://casascuba.example/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'describir_foto', arguments: { id: 'foto-1' } } })
    });
    const res = await atenderMcp(peticion, KV_ENV(), ACCESO);
    const cuerpo = await res.json();
    const contenido = cuerpo.result.content;
    assert.equal(contenido[0].type, 'text');
    assert.ok(!contenido[0].text.includes('__bloques'));
    assert.equal(contenido[1].type, 'image');
  });
});
