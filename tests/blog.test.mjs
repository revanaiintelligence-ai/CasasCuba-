import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { parseArticuloHtml, renderArticulo, inline, slugify, urlSegura, inyectarIndice, inyectarArticulo, revisarArticulo, escapeHtml } from '../public/js/blog-core.mjs';

const DIR = new URL('./fixtures/blog/', import.meta.url);
const slugs = readdirSync(DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const articulos = slugs.map((s) => ({ slug: s, html: readFileSync(new URL(s + '/index.html', DIR), 'utf8') }))
  .filter((x) => x.html.includes('<article class="articulo">'));

test('se leen los 40 artículos actuales con las mismas cifras que la extracción previa', () => {
  const parseados = articulos.map((x) => ({ slug: x.slug, ...parseArticuloHtml(x.html) }));
  assert.equal(parseados.length, 40);
  assert.equal(parseados.reduce((n, a) => n + a.cuerpo.length, 0), 668);
  assert.equal(parseados.filter((a) => a.idioma === 'en').length, 20);
  for (const a of parseados) {
    assert.ok(a.titulo.length >= 3, a.slug);
    assert.ok(a.cuerpo.length > 0, a.slug);
    assert.ok(!/<|&[a-z#0-9]+;/.test(a.cuerpo.map((b) => b.texto).join(' ')), 'residuos HTML en ' + a.slug);
  }
});

test('los enlaces se conservan como [texto](url) y solo con destinos seguros', () => {
  const a = parseArticuloHtml(articulos.find((x) => x.slug === 'comprar-vivienda-playa-o-vedado-la-habana').html);
  const con = a.cuerpo.filter((b) => b.texto.includes('](/catalogo/)'));
  assert.equal(con.length, 1);
  assert.match(inline('[ver](/catalogo/)'), /<a href="\/catalogo\/">ver<\/a>/);
  assert.equal(inline('[mal](javascript:alert(1))'), 'mal');
  assert.equal(inline('[mal](//evil.example)'), 'mal');
  assert.equal(urlSegura('https://wa.me/5355661906'), 'https://wa.me/5355661906');
});

test('render escapa el contenido y no deja pasar HTML', () => {
  const html = renderArticulo({ titulo: '<script>x</script>', idioma: 'es', cuerpo: [{ tipo: 'parrafo', texto: '<img src=x onerror=1> & "hola"' }] });
  assert.ok(!html.includes('<script>x'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=1&gt; &amp; &quot;hola&quot;'));
});

test('imagen de bloque con pie solo cuando existe', () => {
  const sin = renderArticulo({ titulo: 'Título largo', cuerpo: [{ tipo: 'parrafo', texto: 'Texto' }] });
  assert.ok(!sin.includes('blog-imagen'));
  const con = renderArticulo({ titulo: 'Título largo', cuerpo: [{ tipo: 'parrafo', texto: 'Texto', imagen_path: 'blog/a/1.jpg', imagen_alt: 'Fachada', pie: 'Entrada principal' }] }, { base: 'https://p.supabase.co' });
  assert.match(con, /blog-imagen/);
  assert.match(con, /https:\/\/p\.supabase\.co\/storage\/v1\/object\/public\/fotos\/blog\/a\/1\.jpg/);
  assert.match(con, /<figcaption>Entrada principal<\/figcaption>/);
});

test('índice generado con los artículos de la base de datos', () => {
  const shell = readFileSync(new URL('index.html', DIR), 'utf8');
  const out = inyectarIndice(shell, [
    { slug: 'uno-aqui', titulo: 'Uno', idioma: 'es' },
    { slug: 'two-here', titulo: 'Two', idioma: 'en' }
  ]);
  assert.match(out, /<a href="\/blog\/uno-aqui\/">Uno<\/a>/);
  assert.match(out, /<a href="\/blog\/two-here\/">Two<\/a>/);
  assert.ok(!out.includes('comprar-vivienda-playa-o-vedado-la-habana'));
  assert.ok(out.includes('Su opinión y la aplicación'));
});

test('página de artículo: sustituye título, descripción y artículo de la plantilla', () => {
  const shell = articulos[0].html;
  const out = inyectarArticulo(shell, { titulo: 'Título nuevo', idioma: 'es', meta_descripcion: 'Descripción "segura"', cuerpo: [{ tipo: 'parrafo', texto: 'Hola' }] }, { url: 'https://x.test/blog/nuevo/' });
  assert.match(out, /<title>Título nuevo \| CasasCuba Real Estate<\/title>/);
  assert.match(out, /<meta name="description" content="Descripción &quot;segura&quot;">/);
  assert.match(out, /<link rel="canonical" href="https:\/\/x\.test\/blog\/nuevo\/">/);
  assert.ok(!out.includes('comprar en playa o vedado') && out.includes('Hola'));
});

test('slugify y revisión antes de publicar', () => {
  assert.equal(slugify('¿Cómo valorar una casa? (2026)'), 'como-valorar-una-casa-2026');
  const avisos = revisarArticulo({ titulo: 'ab', cuerpo: [], idioma: 'es' });
  assert.ok(avisos.some((x) => /título/.test(x)));
  assert.ok(avisos.some((x) => /contenido/.test(x)));
  const ok = revisarArticulo({ titulo: 'Título válido', meta_descripcion: 'Breve', cuerpo: [{ tipo: 'parrafo', texto: 'x', imagen_path: 'blog/a.jpg', imagen_alt: 'Foto' }] });
  assert.deepEqual(ok, []);
  assert.deepEqual(revisarArticulo({ titulo: 'Título válido', meta_descripcion: 'x', cuerpo: [{ tipo: 'parrafo', texto: 'x', imagen_path: 'b.jpg' }] }).length, 1);
});
