import test from 'node:test';
import assert from 'node:assert/strict';
import { renderFicha, renderNoEncontrada, jsonLd } from '../lib/ficha.mjs';
import { construirSitemap } from '../netlify/functions/sitemap.mjs';
import { construirRobots } from '../netlify/functions/robots.mjs';

const SB = 'https://proyecto.supabase.co';
const ORIGIN = 'https://casascuba911.netlify.app';
const cfg = { agencia_nombre: 'CasasCuba Real Estate', eslogan: 'Propiedades verificadas. Gestión profesional.', email: 'info@casascuba.test', whatsapp_general: '', mensaje_whatsapp: '' };

const prop = {
  id: 'abc', referencia: 'CC-0001', titulo: 'Casa <b>de</b> 3 cuartos en Miramar', tipo: 'casa', operacion: 'venta', estado: 'publicado',
  provincia: 'La Habana', municipio: 'Playa', zona: 'Miramar', precio: 85000, moneda: 'USD', negociable: true, condiciones_negociacion: 'Acepta permuta',
  habitaciones: 3, banos: 2, superficie_construida: 140, superficie_terreno: 220, plantas: 2, garaje: true, piscina: true, patio: false,
  agua: 'Acueducto y cisterna', otras_caracteristicas: ['Cerca del mar'], descripcion: 'Hermosa casa muy bien ubicada. </script><script>alert(1)</script>',
  verificacion: 2, publicada_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-10T10:00:00Z', enlaces_fotos: ['https://drive.google.com/abc', 'javascript:alert(1)'],
  representante: { nombre: 'Rolando', whatsapp: '+53 55661906' },
  fotos: [
    { path: 'abc/2.jpg', thumb_path: 'abc/2_t.jpg', principal: false, orden: 1 },
    { path: 'abc/1.jpg', thumb_path: 'abc/1_t.jpg', principal: true, orden: 0 }
  ]
};

const html = renderFicha({ p: prop, cfg, origin: ORIGIN, supabaseUrl: SB });

test('ficha: SEO, canonical, Open Graph y Twitter', () => {
  assert.match(html, /<title>[^<]*CC-0001[^<]*\| CasasCuba Real Estate<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/casascuba911\.netlify\.app\/p\/CC-0001">/);
  assert.match(html, /property="og:image" content="https:\/\/proyecto\.supabase\.co\/storage\/v1\/object\/public\/fotos\/abc\/1\.jpg"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description" content="85[\u00A0 ]000 USD/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /name="robots" content="index, follow/);
  assert.match(html, /<html lang="es">/);
});

test('ficha: la foto principal va primero aunque no sea la primera en orden', () => {
  const i1 = html.indexOf('abc/1.jpg'), i2 = html.indexOf('abc/2.jpg');
  assert.ok(i1 > -1 && i2 > i1);
});

test('ficha: contenido pedido', () => {
  for (const t of ['85 000 USD', 'Negociable', 'Acepta permuta', 'Playa', 'Miramar', 'La Habana', 'Casa en venta', 'Habitaciones', 'Baños',
    '140 m²', 'Garaje', 'Piscina', 'Acueducto y cisterna', 'Cerca del mar', 'Nivel 2', 'Propiedad visitada', 'Ref. CC-0001', 'Rolando',
    'Copiar enlace', 'Enviar por WhatsApp', 'Facebook', 'Telegram', 'Correo', 'Consultar por WhatsApp']) {
    assert.ok(html.includes(t), 'falta: ' + t);
  }
  assert.ok(!html.includes('Patio</li>'), 'no muestra el patio (false)');
});

test('ficha: botón de WhatsApp usa el número del representante y mensaje con datos', () => {
  const m = /href="(https:\/\/wa\.me\/5355661906\?text=[^"]+)"/.exec(html);
  assert.ok(m, 'enlace wa.me al representante');
  const texto = decodeURIComponent(m[1].replace(/&amp;/g, '&').split('text=')[1]);
  assert.match(texto, /Referencia: CC-0001/);
  assert.match(texto, /Precio: 85 000 USD/);
  assert.match(texto, /Ubicación: Playa, Miramar/);
  assert.match(texto, /casascuba911\.netlify\.app\/p\/CC-0001/);
});

test('ficha: otro representante → otro número', () => {
  const h = renderFicha({ p: { ...prop, representante: { nombre: 'Yanela', whatsapp: '+53 50153709' } }, cfg, origin: ORIGIN, supabaseUrl: SB });
  assert.ok(h.includes('wa.me/5350153709?text='));
  assert.ok(!h.includes('wa.me/5355661906?text='));
  const h2 = renderFicha({ p: { ...prop, whatsapp_override: '+53 59999999' }, cfg, origin: ORIGIN, supabaseUrl: SB });
  assert.ok(h2.includes('wa.me/5359999999?text='));
});

test('ficha: escapado contra XSS (título, descripción, enlaces)', () => {
  assert.ok(!html.includes('<b>de</b>'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('javascript:alert'));
  assert.ok(html.includes('https://drive.google.com/abc'));
  const ld = /<script type="application\/ld\+json">(.*?)<\/script>/s.exec(html)[1];
  JSON.parse(ld); // debe ser JSON válido
  assert.ok(!ld.includes('</script'));
});

test('JSON-LD Schema.org RealEstateListing', () => {
  const ld = jsonLd({ p: prop, cfg, origin: ORIGIN, supabaseUrl: SB });
  assert.equal(ld['@type'], 'RealEstateListing');
  assert.equal(ld.identifier, 'CC-0001');
  assert.equal(ld.url, ORIGIN + '/p/CC-0001');
  assert.equal(ld.offers.price, 85000);
  assert.equal(ld.offers.priceCurrency, 'USD');
  assert.equal(ld.offers.availability, 'https://schema.org/InStock');
  assert.equal(ld.provider.name, 'CasasCuba Real Estate');
  assert.equal(ld.about['@type'], 'House');
  assert.equal(ld.about.address.addressLocality, 'Playa');
  assert.equal(ld.about.address.addressCountry, 'CU');
  assert.equal(ld.about.numberOfBedrooms, 3);
  assert.equal(ld.image.length, 2);
  assert.ok(ld.image[0].endsWith('abc/1.jpg'));
});

test('JSON-LD: MLC no es moneda ISO → no se inventa priceCurrency', () => {
  const ld = jsonLd({ p: { ...prop, moneda: 'MLC' }, cfg, origin: ORIGIN, supabaseUrl: SB });
  assert.equal(ld.offers, undefined);
  assert.ok(ld.about.additionalProperty.some((x) => /MLC/.test(String(x.value))));
});

test('estados: reservada avisa; vendida no se indexa y se marca agotada', () => {
  const r = renderFicha({ p: { ...prop, estado: 'reservado' }, cfg, origin: ORIGIN, supabaseUrl: SB });
  assert.match(r, /Propiedad reservada/);
  const v = renderFicha({ p: { ...prop, estado: 'vendido' }, cfg, origin: ORIGIN, supabaseUrl: SB });
  assert.match(v, /ya fue vendida/);
  assert.match(v, /noindex/);
  assert.ok(v.includes('SoldOut'));
});

test('sin fotos y sin precio no rompe la ficha', () => {
  const h = renderFicha({ p: { ...prop, fotos: [], precio: null, moneda: null, representante: null }, cfg: { ...cfg, whatsapp_general: '+53 52222222' }, origin: ORIGIN, supabaseUrl: SB });
  assert.match(h, /Precio a consultar/);
  assert.match(h, /Fotografías próximamente/);
  assert.ok(h.includes('wa.me/5352222222?text='));
  assert.match(h, /og:image" content="https:\/\/casascuba911\.netlify\.app\/img\/og-inicio\.jpg"/, 'sin fotos usa la imagen de marca');
  assert.match(h, /twitter:card" content="summary_large_image"/);
});

test('modo imprimir (PDF) activa window.print', () => {
  const h = renderFicha({ p: prop, cfg, origin: ORIGIN, supabaseUrl: SB, print: true });
  assert.match(h, /window\.print\(\)/);
  assert.ok(!html.includes('window.print()'));
});

test('página 404 es noindex', () => {
  assert.match(renderNoEncontrada({ cfg, origin: ORIGIN }), /noindex/);
});

test('sitemap.xml incluye inicio y fichas con imagen; robots apunta al sitemap', () => {
  const x = construirSitemap(ORIGIN, [{ referencia: 'CC-0001', updated_at: '2026-12-10T10:00:00Z', fotos: [{ path: 'abc/1.jpg' }] }, { referencia: 'CC-0002', fotos: [] }], SB);
  assert.match(x, /<loc>https:\/\/casascuba911\.netlify\.app\/<\/loc>/);
  assert.match(x, /<loc>https:\/\/casascuba911\.netlify\.app\/p\/CC-0001<\/loc>/);
  assert.match(x, /<image:loc>https:\/\/proyecto\.supabase\.co\/storage\/v1\/object\/public\/fotos\/abc\/1\.jpg<\/image:loc>/);
  assert.match(x, /\/p\/CC-0002/);
  const r = construirRobots(ORIGIN);
  assert.match(r, /Disallow: \/admin\//);
  assert.match(r, /Sitemap: https:\/\/casascuba911\.netlify\.app\/sitemap\.xml/);
});
