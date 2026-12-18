const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const iniciar = require('./mock-server.cjs');

(async () => {
  const { srv, port } = await iniciar();
  const base = `http://localhost:${port}`;
  const browser = await chromium.launch();
  const errores = [];
  const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/logo\.png|404/.test(m.text())) errores.push('console: ' + m.text()); });

  // ---- Catálogo
  await page.goto(base + '/');
  await page.waitForSelector('#rejilla .tarjeta-prop');
  let n = await page.locator('#rejilla .tarjeta-prop').count();
  console.log('catálogo sin filtros →', n, 'tarjetas');
  assert.equal(n, 4, 'publicado×3 + reservado×1; sin borrador/vendido/retirado');
  const textos = await page.locator('#rejilla').innerText();
  assert.ok(!/BORRADOR|VENDIDA|RETIRADA/.test(textos), 'no se filtran estados ocultos');
  assert.equal(await page.locator('#sec-destacadas:not([hidden]) .tarjeta-prop').count(), 1, 'destacadas');
  assert.ok((await page.locator('#wa-flot').getAttribute('href')).includes('wa.me/5352222222'), 'WhatsApp general');
  assert.match(await page.locator('#resumen').innerText(), /4 de 4/);
  // Recién publicadas: visible en portada limpia, ordenadas de más reciente a menos, sin ocultos
  await page.waitForSelector('#sec-recientes:not([hidden]) .tarjeta-prop');
  const rec = await page.locator('#rej-recientes .tarjeta-prop .tp-ref').allInnerTexts();
  console.log('recién publicadas →', rec);
  assert.deepEqual(rec.map((t) => t.split(' ')[0]), ['CC-0001', 'CC-0002', 'CC-0003', 'CC-0005'], 'orden por fecha de publicación; sin borrador/vendida/retirada');

  // filtros reales
  await page.click('#b-filtros');
  await page.selectOption('#f-provincia', 'La Habana');
  assert.ok((await page.locator('#f-municipio option').allInnerTexts()).includes('Playa'));
  assert.ok(!(await page.locator('#f-municipio option').allInnerTexts()).includes('Güines'), 'municipio depende de provincia');
  await page.selectOption('#f-tipo', 'casa');
  await page.click('#filtros button[type=submit]');
  await page.waitForFunction(() => document.querySelectorAll('#rejilla .tarjeta-prop').length === 1);
  assert.ok(await page.locator('#sec-recientes').isHidden(), 'con filtros activos se oculta «Recién publicadas»');
  console.log('filtro La Habana + casa →', await page.locator('#rejilla .tp-titulo').allInnerTexts());

  await page.click('#b-limpiar');
  await page.waitForFunction(() => document.querySelectorAll('#rejilla .tarjeta-prop').length === 4);
  assert.ok(await page.locator('#sec-recientes').isVisible(), 'al limpiar vuelve «Recién publicadas»');
  await page.selectOption('#f-moneda', 'USD'); await page.fill('#f-pmin', '10000'); await page.fill('#f-pmax', '200000');
  await page.click('#filtros button[type=submit]');
  await page.waitForFunction(() => document.querySelectorAll('#rejilla .tarjeta-prop').length === 2);
  await page.selectOption('#f-orden', 'precio_asc');
  await page.waitForTimeout(300);
  let precios = await page.locator('#rejilla .tp-precio').allInnerTexts();
  console.log('precio asc →', precios);
  assert.ok(precios[0].startsWith('15') && precios[1].startsWith('120'), 'orden ascendente');
  await page.selectOption('#f-orden', 'precio_desc'); await page.waitForTimeout(300);
  precios = await page.locator('#rejilla .tp-precio').allInnerTexts();
  assert.ok(precios[0].startsWith('120'), 'orden descendente');
  assert.match(page.url(), /moneda=USD/, 'filtros en la URL (compartibles)');

  // búsqueda por texto
  await page.goto(base + '/?q=vedado');
  await page.waitForSelector('#rejilla .tarjeta-prop');
  assert.equal(await page.locator('#rejilla .tarjeta-prop').count(), 1);

  // ---- Ir a la ficha desde la tarjeta
  await page.goto(base + '/');
  await page.waitForSelector('#rejilla .tarjeta-prop');
  await page.locator('#rejilla .tarjeta-prop', { hasText: 'CC-0001' }).click();
  await page.waitForURL(/\/p\/CC-0001$/);
  assert.match(await page.title(), /CC-0001/);
  assert.equal(await page.locator('h1').innerText(), 'Casa con piscina en Miramar');
  const wa = await page.locator('.contacto a.btn-wa').getAttribute('href');
  assert.ok(wa.startsWith('https://wa.me/5355661906?text='), 'Rolando para CC-0001');
  console.log('WhatsApp CC-0001 →', decodeURIComponent(wa.split('text=')[1]).replace(/\n/g, ' | '));

  // galería + lightbox
  await page.click('.g-main');
  assert.ok(await page.locator('#lb').isVisible());
  assert.equal(await page.locator('#lb-c').innerText(), '1 / 2');
  await page.click('#lb-next');
  assert.equal(await page.locator('#lb-c').innerText(), '2 / 2');
  await page.keyboard.press('Escape');
  assert.ok(!(await page.locator('#lb').isVisible()));

  // copiar enlace
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.click('#b-copiar');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${base}/p/CC-0001`);
  assert.equal(await page.locator('#b-copiar').innerText(), 'Enlace copiado');

  // sin scroll horizontal en móvil
  const ancho = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(ancho[0] <= ancho[1], 'sin desbordamiento horizontal: ' + ancho);
  await page.screenshot({ path: process.env.SHOTS + '/ficha-movil.png', fullPage: false });

  // enlace corto alternativo, 404 y estados
  const otro = await ctx.newPage();
  assert.equal((await otro.goto(base + '/propiedad/CC-0002')).status(), 200);
  assert.equal((await otro.goto(base + '/p/CC-0004')).status(), 404, 'borrador');
  assert.equal((await otro.goto(base + '/p/CC-0007')).status(), 404, 'retirada');
  assert.equal((await otro.goto(base + '/p/CC-0006')).status(), 200, 'vendida: ficha con aviso');
  assert.match(await otro.locator('.aviso').innerText(), /vendida/);
  assert.equal((await otro.goto(base + '/p/CC-0005')).status(), 200);
  assert.match(await otro.locator('.aviso').innerText(), /reservada/i);
  // sitemap / robots
  const sm = await (await otro.goto(base + '/sitemap.xml')).text();
  assert.ok(sm.includes('/p/CC-0001') && sm.includes('/p/CC-0005') && !sm.includes('CC-0004') && !sm.includes('CC-0006') && !sm.includes('CC-0007'));
  assert.match(await (await otro.goto(base + '/robots.txt')).text(), /Sitemap: http:\/\/localhost:\d+\/sitemap\.xml/);

  // escritorio
  const d = await browser.newPage({ viewport: { width: 1366, height: 800 } });
  await d.goto(base + '/'); await d.waitForSelector('#rejilla .tarjeta-prop');
  await d.screenshot({ path: process.env.SHOTS + '/inicio-escritorio.png' });
  await d.goto(base + '/p/CC-0001'); await d.screenshot({ path: process.env.SHOTS + '/ficha-escritorio.png' });

  await browser.close(); srv.close();
  if (errores.length) { console.error('ERRORES DE CONSOLA:', errores); process.exit(1); }
  console.log('PÚBLICO OK');
})().catch((e) => { console.error('FALLO', e); process.exit(1); });
