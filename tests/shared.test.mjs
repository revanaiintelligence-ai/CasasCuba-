import test from 'node:test';
import assert from 'node:assert/strict';
import CC from '../public/js/shared.js';

test('precio se muestra tal cual, sin conversión', () => {
  assert.equal(CC.formatoPrecio(85000, 'USD'), '85 000 USD');
  assert.equal(CC.formatoPrecio(1250.5, 'MLC'), '1 250,50 MLC');
  assert.equal(CC.formatoPrecio(null, 'USD'), 'Precio a consultar');
  assert.equal(CC.formatoPrecio(5000000, 'CUP'), '5 000 000 CUP');
});

test('normalizarWhatsApp: formatos cubanos', () => {
  assert.equal(CC.normalizarWhatsApp('+53 55661906'), '5355661906');
  assert.equal(CC.normalizarWhatsApp('+53 50153709'), '5350153709');
  assert.equal(CC.normalizarWhatsApp('55661906'), '5355661906');
  assert.equal(CC.normalizarWhatsApp('0053 55661906'), '5355661906');
  assert.equal(CC.normalizarWhatsApp(''), '');
});

test('mensaje de WhatsApp lleva referencia, título, precio, ubicación y enlace', () => {
  const p = { referencia: 'CC-0001', titulo: 'Casa en Miramar', precio: 85000, moneda: 'USD', municipio: 'Playa', zona: 'Miramar' };
  const m = CC.mensajeWhatsApp(p, '', 'https://x.test/p/CC-0001');
  assert.match(m, /Referencia: CC-0001/);
  assert.match(m, /Propiedad: Casa en Miramar/);
  assert.match(m, /Precio: 85 000 USD/);
  assert.match(m, /Ubicación: Playa, Miramar/);
  assert.match(m, /https:\/\/x\.test\/p\/CC-0001/);
  assert.match(m, /Hola, estoy interesado\/a en esta propiedad de CasasCuba Real Estate\./);
  const link = CC.waLink('+53 55661906', m);
  assert.ok(link.startsWith('https://wa.me/5355661906?text='));
  assert.ok(decodeURIComponent(link).includes('Referencia: CC-0001'));
});

test('cada propiedad usa SU número: override > representante > general', () => {
  const rolando = { nombre: 'Rolando', whatsapp: '+53 55661906' };
  assert.equal(CC.numeroDeContacto({ representante: rolando }, { whatsapp_general: '+53 1' }), '+53 55661906');
  assert.equal(CC.numeroDeContacto({ representante: rolando, whatsapp_override: '+53 59999999' }, {}), '+53 59999999');
  assert.equal(CC.numeroDeContacto({}, { whatsapp_general: '+53 52222222' }), '+53 52222222');
  assert.equal(CC.numeroDeContacto({}, {}, [{ whatsapp: '+53 50153709' }]), '+53 50153709');
});

test('referencias y enlaces', () => {
  assert.ok(CC.referenciaValida('CC-0001'));
  assert.ok(!CC.referenciaValida('cc-1'));
  assert.ok(!CC.referenciaValida('CC-0001; drop table'));
  assert.equal(CC.enlacePropiedad('https://casascuba911.netlify.app/', 'CC-0001'), 'https://casascuba911.netlify.app/p/CC-0001');
});

test('escapeHtml y urlSegura bloquean inyección', () => {
  assert.equal(CC.escapeHtml('<img src=x onerror="a()">'), '&lt;img src=x onerror=&quot;a()&quot;&gt;');
  assert.equal(CC.urlSegura('javascript:alert(1)'), '');
  assert.equal(CC.urlSegura('https://drive.google.com/x'), 'https://drive.google.com/x');
});

test('consultaCatalogo: filtros reales y solo estados visibles', () => {
  const q = new URLSearchParams(CC.consultaCatalogo({
    municipio: 'Playa', tipo: 'casa', operacion: 'venta', moneda: 'USD', precioMin: '50000', precioMax: '100000',
    habitaciones: '3', banos: '2', piscina: true, orden: 'precio_asc', busqueda: 'mira,mar()'
  }, { pagina: 2, porPagina: 12 }));
  assert.equal(q.get('estado'), 'in.(publicado,reservado)');
  assert.equal(q.get('municipio'), 'eq.Playa');
  assert.equal(q.get('tipo'), 'eq.casa');
  assert.equal(q.get('operacion'), 'eq.venta');
  assert.equal(q.get('moneda'), 'eq.USD');
  assert.deepEqual(q.getAll('precio'), ['gte.50000', 'lte.100000']);
  assert.equal(q.get('habitaciones'), 'gte.3');
  assert.equal(q.get('banos'), 'gte.2');
  assert.equal(q.get('piscina'), 'eq.true');
  assert.match(q.get('order'), /^precio\.asc/);
  assert.equal(q.get('offset'), '24');
  assert.ok(!q.get('or').includes(','.repeat(2)) && !/[()]{2}/.test(q.get('or').slice(1, -1).replace(/\.ilike\.\*/g, '')), 'la búsqueda se sanea');
});

test('sin moneda no se filtra ni ordena por precio (no se mezclan monedas)', () => {
  const q = new URLSearchParams(CC.consultaCatalogo({ precioMin: '100', precioMax: '200', orden: 'precio_desc' }));
  assert.equal(q.getAll('precio').length, 0);
  assert.match(q.get('order'), /^publicada_at/);
});

test('el catálogo nunca pide borrador, pendiente, vendido, alquilado ni retirado', () => {
  const q = new URLSearchParams(CC.consultaCatalogo({}));
  const est = q.get('estado');
  for (const no of ['borrador', 'pendiente', 'vendido', 'alquilado', 'retirado']) assert.ok(!est.includes(no), no);
});
