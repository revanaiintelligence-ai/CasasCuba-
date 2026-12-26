import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ejecutar } from '../lib/mcp/herramientas.mjs';
import { enmascarar, ocultarTelefonos } from '../lib/mcp/catalogo.mjs';

const SB = 'https://proyecto.supabase.co';
const ACCESO = { token: 'a'.repeat(40), userId: 'u-1' };

class KVMem { constructor() { this.m = new Map(); } async get(k, t) { if (!this.m.has(k)) return null; const v = this.m.get(k); return t === 'json' ? JSON.parse(v) : v; } async put(k, v) { this.m.set(k, String(v)); } async delete(k) { this.m.delete(k); } }
const ENV = () => ({ SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test', OAUTH_KV: new KVMem() });

const base = { referencia: 'CC-0001', titulo: 'Casa en Miramar', tipo: 'casa', operacion: 'venta', estado: 'publicado', negociable: false, municipio: 'Playa', zona: 'Miramar', habitaciones: 3, banos: 2, superficie_construida: 120, superficie_terreno: 200, plantas: 1, garaje: true, piscina: false, patio: true, updated_at: '2026-12-20' };

const PROPIEDADES = [
  { ...base, id: 'p1', precio: 100000, moneda: 'USD', descripcion: 'Casa amplia con patio.', ubicacion_exacta: 'SECRETO', direccion: 'calle 1', whatsapp_override: null, representante: { nombre: 'Ana', whatsapp: '+53 5 555 1234' } },
  { ...base, id: 'p2', referencia: 'CC-0002', titulo: 'Casa 2', precio: 95000, moneda: 'USD', habitaciones: 2 },
  { ...base, id: 'p3', referencia: 'CC-0003', titulo: 'Casa cara', precio: 300000, moneda: 'USD' },
  { ...base, id: 'p4', referencia: 'CC-0004', titulo: 'Apartamento', tipo: 'apartamento', precio: 98000, moneda: 'USD' },
  { ...base, id: 'p5', referencia: 'CC-0005', titulo: 'Casa en CUP', precio: 90000, moneda: 'CUP' }
];

const SOLICITUDES = [
  { id: 'sol-1', tipo: 'comprar', estado: 'nueva', nombre: 'Luis', contacto: '+53 5 123 4567', canal: 'whatsapp', datos: { busco: 'casa con patio', zona: 'Playa', mensaje: 'Llámeme al 5 123 4567 por favor' }, created_at: '2026-12-25' },
  { id: 'sol-2', tipo: 'alerta', estado: 'nueva', nombre: 'Marta', contacto: 'marta@correo.cu', canal: 'email', datos: { zona: 'Miramar', precio_min: 80000, precio_max: 120000, moneda: 'USD' }, created_at: '2026-12-24' },
  { id: 'sol-3', tipo: 'valoracion', estado: 'atendida', nombre: null, contacto: '+53 5 999 0000', canal: 'telefono', datos: { comentario: 'Buen servicio' }, created_at: '2026-12-20' }
];

// Supabase simulado: filtros eq, neq, in, gte, lte e ilike; PATCH y auditoría.
function crearDb() {
  const db = { propiedades: structuredClone(PROPIEDADES), solicitudes: structuredClone(SOLICITUDES), llamadas: [] };
  db.fetch = async (url, opts = {}) => {
    const u = new URL(String(url));
    const m = opts.method || 'GET';
    db.llamadas.push({ url: u.pathname + u.search, metodo: m, cuerpo: opts.body });
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
    if (u.pathname.endsWith('/rest/v1/mcp_auditoria')) return json([{ id: 1 }], 201);
    const tabla = u.pathname.split('/rest/v1/')[1];
    const datos = tabla === 'propiedades' ? db.propiedades : tabla === 'solicitudes' ? db.solicitudes : null;
    if (!datos) return json([], 404);
    if (m === 'PATCH') {
      const f = datos.find((x) => x.id === u.searchParams.get('id').slice(3));
      if (f) Object.assign(f, JSON.parse(opts.body));
      return json(f ? [f] : []);
    }
    const cumple = (fila, k, v) => {
      if (['select', 'order', 'limit'].includes(k)) return true;
      const op = v.slice(0, v.indexOf('.'));
      const val = v.slice(v.indexOf('.') + 1);
      const x = fila[k];
      switch (op) {
        case 'eq': return String(x) === val;
        case 'neq': return String(x) !== val;
        case 'in': return val.slice(1, -1).split(',').includes(String(x));
        case 'gte': return Number(x) >= Number(val);
        case 'lte': return Number(x) <= Number(val);
        case 'ilike': return String(x ?? '').toLowerCase().includes(val.replace(/\*/g, '').toLowerCase());
        default: return true;
      }
    };
    let res = datos.filter((f) => [...u.searchParams].every(([k, v]) => cumple(f, k, v)));
    if (u.searchParams.get('limit') === '1') res = res.slice(0, 1);
    return json(res);
  };
  return db;
}

async function conDb(db, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = db.fetch;
  try { return await fn(); } finally { globalThis.fetch = original; }
}

test('el teléfono sale con los últimos 4 dígitos y el correo parcial', () => {
  assert.equal(enmascarar('+53 5 123 4567'), '•••• 4567');
  assert.equal(enmascarar('marta@correo.cu'), 'm***@correo.cu');
  assert.equal(enmascarar('+53 5 123 4567', true), '+53 5 123 4567');
  assert.equal(ocultarTelefonos('Llámeme al 5 123 4567 por favor'), 'Llámeme al [número oculto] por favor');
});

test('ver_solicitudes oculta el contacto y los teléfonos escritos en el mensaje', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('ver_solicitudes', { tipo: 'comprar' }, ENV(), ACCESO);
    assert.equal(r.contacto_completo, false);
    assert.equal(r.solicitudes[0].contacto, '•••• 4567');
    assert.ok(!JSON.stringify(r).includes('5 123 4567'));
    assert.ok(r.solicitudes[0].datos.mensaje.includes('[número oculto]'));
  });
});

test('ver_solicitudes muestra el número completo solo si se pide con contacto_completo', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('ver_solicitudes', { tipo: 'comprar', contacto_completo: true }, ENV(), ACCESO);
    assert.equal(r.solicitudes[0].contacto, '+53 5 123 4567');
  });
});

test('ninguna herramienta de catálogo pide ubicación exacta ni dirección', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const env = ENV();
    await ejecutar('comparar_propiedades', { referencias: ['CC-0001', 'CC-0002'] }, env, ACCESO);
    await ejecutar('mejorar_descripcion', { referencia: 'CC-0001' }, env, ACCESO);
    await ejecutar('texto_redes', { referencia: 'CC-0001', canal: 'facebook' }, env, ACCESO);
    await ejecutar('similares', { referencia: 'CC-0001' }, env, ACCESO);
    const consultas = db.llamadas.filter((c) => c.url.includes('/rest/v1/propiedades')).map((c) => c.url).join('\n');
    assert.ok(!/ubicacion_exacta|direccion/.test(consultas));
  });
});

test('comparar_propiedades indica qué campos difieren y avisa de referencias que faltan', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('comparar_propiedades', { referencias: ['CC-0001', 'CC-0002'] }, ENV(), ACCESO);
    assert.equal(r.propiedades.length, 2);
    assert.ok(r.campos_que_difieren.includes('precio'));
    assert.ok(!r.campos_que_difieren.includes('tipo'));
    await assert.rejects(() => ejecutar('comparar_propiedades', { referencias: ['CC-0001', 'CC-0099'] }, ENV(), ACCESO), /CC-0099/);
  });
});

test('similares: mismo tipo, operación y municipio; precio cercano solo con la misma moneda', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('similares', { referencia: 'CC-0001' }, ENV(), ACCESO);
    const refs = r.similares.map((s) => s.referencia);
    assert.deepEqual(refs, ['CC-0002', 'CC-0005']);
    assert.ok(!refs.includes('CC-0001'));
    assert.ok(!refs.includes('CC-0003'), 'precio fuera del 30 %');
    assert.ok(!refs.includes('CC-0004'), 'otro tipo');
  });
});

test('mejorar_descripcion devuelve datos y la descripción actual sin guardar nada', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('mejorar_descripcion', { referencia: 'CC-0001' }, ENV(), ACCESO);
    assert.equal(r.descripcion_actual, 'Casa amplia con patio.');
    assert.ok(!db.llamadas.some((c) => c.metodo === 'PATCH'));
  });
});

test('texto_redes para WhatsApp añade el enlace del representante con el icono 💬', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('texto_redes', { referencia: 'CC-0001', canal: 'whatsapp' }, ENV(), ACCESO);
    assert.equal(r.icono, '💬');
    assert.equal(r.enlace_ficha, 'https://casascuba.cubacasas911.workers.dev/p/CC-0001');
    assert.ok(r.enlace_whatsapp_canal.startsWith('https://wa.me/5355551234?text='));
    assert.ok(decodeURIComponent(r.enlace_whatsapp_canal).includes('CC-0001'));
    assert.ok(decodeURIComponent(r.enlace_whatsapp_canal).includes('/p/CC-0001'));
  });
});

test('texto_redes para Facebook no añade enlace de WhatsApp', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('texto_redes', { referencia: 'CC-0001', canal: 'facebook' }, ENV(), ACCESO);
    assert.equal(r.enlace_whatsapp_canal, undefined);
    assert.equal(r.icono, undefined);
  });
});

test('atender_solicitud propone el cambio y confirmar lo guarda con auditoría', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const env = ENV();
    const prop = await ejecutar('atender_solicitud', { id: 'sol-1', estado: 'atendida', notas: 'Llamada hecha' }, env, ACCESO);
    assert.equal(prop.cambio.antes.estado, 'nueva');
    assert.equal(prop.cambio.despues.estado, 'atendida');
    assert.equal(db.solicitudes.find((s) => s.id === 'sol-1').estado, 'nueva', 'la propuesta no escribe');
    await ejecutar('confirmar_cambio', { id: prop.id }, env, ACCESO);
    const s = db.solicitudes.find((x) => x.id === 'sol-1');
    assert.equal(s.estado, 'atendida');
    assert.equal(s.notas, 'Llamada hecha');
    assert.ok(db.llamadas.some((c) => c.url.includes('mcp_auditoria')));
  });
});

test('atender_solicitud no propone nada si ya está atendida', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('atender_solicitud', { id: 'sol-3', estado: 'atendida' }, ENV(), ACCESO);
    assert.equal(r.sin_cambios, true);
  });
});

test('coincidencias de una alerta filtra por zona, moneda y rango de precio', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('coincidencias', { solicitud_id: 'sol-2' }, ENV(), ACCESO);
    const refs = r.coincidencias.map((c) => c.referencia);
    assert.deepEqual(refs.sort(), ['CC-0001', 'CC-0002', 'CC-0004'].sort());
    assert.ok(!refs.includes('CC-0003'), 'precio por encima del máximo');
    assert.ok(!refs.includes('CC-0005'), 'otra moneda');
  });
});

test('coincidencias de un tipo sin criterios avisa en vez de buscar', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('coincidencias', { solicitud_id: 'sol-3' }, ENV(), ACCESO);
    assert.ok(r.nota);
    assert.equal(r.coincidencias, undefined);
  });
});

test('resumen_catalogo cuenta propiedades y solicitudes nuevas sin datos personales', async () => {
  const db = crearDb();
  await conDb(db, async () => {
    const r = await ejecutar('resumen_catalogo', {}, ENV(), ACCESO);
    assert.equal(r.propiedades.total, 5);
    assert.equal(r.solicitudes_nuevas.total, 2);
    assert.ok(!JSON.stringify(r).includes('Luis'));
  });
});
