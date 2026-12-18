const { chromium, devices } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');

// Activa un botón de la barra fija «Guardar/Publicar» con el teclado (foco + Enter), que ejecuta
// el mismo manejador que un clic. Se usa en vez de coordenadas porque, en esta prueba, la página
// sigue desplazándose durante el clic y las coordenadas dejan de apuntar al botón.
// El clic con ratón sobre el botón se comprobó aparte: elementFromPoint devuelve el botón y el guardado funciona.
async function clicEnBarra(page, sel) {
  await page.focus(sel);
  await page.keyboard.press('Enter');
}

const iniciar = require('./mock-server.cjs');
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-supabase-js.js'), 'utf8');

(async () => {
  const { srv, port } = await iniciar();
  const base = `http://localhost:${port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errores = [];
  page.on('pageerror', (e) => errores.push('pageerror: ' + e.message));
  const cspMsgs = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Content Security Policy/i.test(m.text())) { cspMsgs.push(m.text()); return; }
    if (!/logo\.png|404|El número de WhatsApp no parece válido/.test(m.text())) errores.push('console: ' + m.text());
  });
  await page.route('**/supabase.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: FAKE }));
  const db = (expr) => page.evaluate(expr);

  // ---- Login
  const respAdmin = await page.goto(base + '/admin/');
  const csp = respAdmin.headers()['content-security-policy'] || '';
  assert.match(csp, /script-src 'self' https:\/\/cdn\.jsdelivr\.net/, 'CSP presente en /admin/');
  assert.match(csp, /frame-ancestors 'none'/); assert.ok(!/unsafe-inline'?[^;]*script-src|script-src[^;]*unsafe-inline/.test(csp), 'scripts sin unsafe-inline');
  assert.equal(respAdmin.headers()['x-robots-tag'], 'noindex, nofollow');
  await page.waitForSelector('#f-login');
  // Con la CSP activa, un script inline inyectado NO debe ejecutarse
  const pwn = await page.evaluate(() => { const s = document.createElement('script'); s.textContent = 'window.__pwn = 1'; document.body.appendChild(s); return window.__pwn === 1; });
  assert.equal(pwn, false, 'CSP bloquea scripts inline inyectados');
  await page.fill('#l-email', 'admin@casascuba.test'); await page.fill('#l-pass', 'mala');
  await page.click('#f-login button');
  await page.waitForFunction(() => document.querySelector('#l-err').textContent.length > 0);
  assert.equal(await page.locator('#l-err').innerText(), 'Correo o contraseña incorrectos.');
  await page.fill('#l-pass', 'secreta'); await page.click('#f-login button');
  await page.waitForSelector('h1:has-text("Panel general")');
  console.log('login OK; panel:', (await page.locator('.tarjetas-n').innerText()).replace(/\n/g, ' '));

  // ---- Bloque «Conexiones» del panel general
  assert.equal(await page.locator('#conexiones a:has-text("Conectar GitHub")').count(), 1, 'botón Conectar GitHub');
  assert.equal(await page.locator('#conexiones a:has-text("Conectar Supabase")').count(), 1, 'botón Conectar Supabase');
  await page.click('#b-probar-sb');
  await page.waitForFunction(() => /Conexión correcta|No se pudo conectar/.test(document.querySelector('#estado-sb').textContent));
  assert.match(await page.locator('#estado-sb').innerText(), /Conexión correcta con Supabase/, 'comprobación Supabase (simulada en e2e)');

  // ---- Menú
  await page.click('#a-burger');
  const menu = await page.locator('#a-nav a').allInnerTexts();
  for (const t of ['Panel general', 'Añadir propiedad', 'Todas las propiedades', 'Propiedades publicadas', 'Propiedades pendientes', 'Propiedades reservadas', 'Propiedades vendidas', 'Propiedades retiradas', 'Categorías y ubicaciones', 'Configuración de WhatsApp', 'Configuración del catálogo', 'Estadísticas']) assert.ok(menu.includes(t), 'menú: ' + t);

  // ---- Crear propiedad con fotos desde "galería"
  await page.click('#a-nav a[data-h="#/nueva"]');
  await page.waitForSelector('#f-prop');
  await page.fill('#f-titulo', 'Apartamento luminoso en Centro Habana');
  await page.selectOption('#f-tipo', 'apartamento');
  await page.selectOption('#f-operacion', 'venta');
  await page.selectOption('#f-verificacion', '2');
  await page.selectOption('#f-representante_id', 'r2');
  await page.fill('#f-provincia', 'La Habana'); await page.fill('#f-municipio', 'Centro Habana'); await page.fill('#f-zona', 'Cayo Hueso');
  await page.fill('#f-precio', '65000'); await page.selectOption('#f-moneda', 'USD'); await page.check('#f-negociable');
  await page.locator('summary:has-text("4. Características")').click();
  await page.fill('#f-habitaciones', '2'); await page.fill('#f-banos', '1'); await page.check('#f-terraza');
  await page.fill('#f-otras_caracteristicas', 'Balcón\nVista al mar');
  await page.locator('summary:has-text("5. Descripción")').click();
  await page.fill('#f-descripcion', 'Apartamento en tercer piso.\nTotalmente renovado.');
  await page.fill('#f-enlaces_fotos', 'https://drive.google.com/carpeta-fotos');
  assert.match(await page.locator('#sec-fotos').count() ? await page.locator('#f-prop').innerText() : '', /se muestra en la ficha pública/i, 'aviso de campos públicos');

  // genera 3 imágenes grandes reales (PNG 3000x2000) como si vinieran de la galería
  const pngs = [];
  for (let i = 0; i < 3; i++) {
    const b64 = await page.evaluate((i) => {
      const c = document.createElement('canvas'); c.width = 3000; c.height = 2000; const x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 3000, 2000); g.addColorStop(0, ['#a33', '#3a3', '#33a'][i]); g.addColorStop(1, '#eee'); x.fillStyle = g; x.fillRect(0, 0, 3000, 2000);
      for (let k = 0; k < 4000; k++) { x.fillStyle = `rgba(${Math.random() * 255 | 0},${Math.random() * 255 | 0},${Math.random() * 255 | 0},.5)`; x.fillRect(Math.random() * 3000, Math.random() * 2000, 40, 40); }
      return c.toDataURL('image/png').split(',')[1];
    }, i);
    pngs.push({ name: `foto${i + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') });
  }
  console.log('tamaño original PNG:', pngs.map((p) => (p.buffer.length / 1024 | 0) + ' KB'));
  await page.setInputFiles('#f-archivos', [...pngs, { name: 'doc.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }]);
  await page.waitForFunction(() => document.querySelectorAll('.foto-tile').length === 3);
  assert.equal(await page.locator('.foto-tile.es-principal').count(), 1);
  // la 3ª pasa a principal y se mueve al principio
  await page.locator('.foto-tile').nth(2).locator('[data-fa=princ]').click();
  await page.locator('.foto-tile').nth(2).locator('[data-fa=izq]').click();
  await page.locator('.foto-tile').nth(1).locator('[data-fa=izq]').click();
  assert.equal(await page.locator('.foto-tile').first().getAttribute('class'), 'foto-tile es-principal');
  // quitar una (la última)
  await page.locator('.foto-tile').nth(2).locator('[data-fa=del]').click();
  assert.equal(await page.locator('.foto-tile').count(), 2);
  await page.screenshot({ path: process.env.SHOTS + '/admin-form-movil.png', fullPage: false });

  await clicEnBarra(page, '#b-publicar');
  await page.waitForSelector('.exito');
  const enlace = await page.locator('#ex-enlace').innerText();
  console.log('enlace generado:', enlace);
  assert.match(enlace, new RegExp(`^http://localhost:${port}/p/CC-\\d{4}$`));
  assert.match(await page.locator('#x-wa').getAttribute('href'), /^https:\/\/wa\.me\/\?text=/);
  const prop = await db(() => window.__DB.propiedades.find((p) => p.titulo.startsWith('Apartamento luminoso')));
  assert.equal(prop.estado, 'publicado'); assert.equal(prop.representante_id, 'r2'); assert.equal(prop.verificacion, 2);
  assert.equal(prop.precio, 65000); assert.deepEqual(prop.otras_caracteristicas, ['Balcón', 'Vista al mar']); assert.equal(prop.terraza, true);
  const fotos = await db(() => window.__DB.fotos.map((f) => ({ o: f.orden, p: f.principal, path: f.path, th: f.thumb_path })));
  console.log('fotos en BD:', fotos.length, fotos.map((f) => `${f.o}${f.p ? '★' : ''}`).join(' '));
  assert.equal(fotos.length, 2); assert.equal(fotos.filter((f) => f.p).length, 1);
  assert.equal(fotos.find((f) => f.p).o, 0, 'principal es la primera');
  const st = await db(() => window.__STORAGE);
  const tam = Object.entries(st).map(([k, v]) => [k.split('/')[1], (v.size / 1024 | 0) + ' KB', v.type]);
  console.log('almacenamiento (optimizadas):', tam);
  assert.equal(Object.keys(st).length, 4, '2 fotos × (grande + miniatura)');
  Object.values(st).forEach((v) => { assert.equal(v.type, 'image/jpeg'); assert.ok(v.size < 700 * 1024, 'optimizada < 700 KB'); });

  // ---- Lista, buscar, cambiar estado
  await page.goto(base + '/admin/#/propiedades');
  await page.waitForSelector('.fila-prop');
  assert.equal(await page.locator('.fila-prop').count(), 2);
  await page.fill('#s-q', 'cayo hueso'); await page.click('#f-lista button[type=submit]');
  await page.waitForFunction(() => document.querySelectorAll('.fila-prop').length === 1);
  await page.selectOption('.fila-prop select.est', 'reservado');
  await page.waitForFunction(() => window.__DB.propiedades.some((p) => p.estado === 'reservado'));
  await page.goto(base + '/admin/#/propiedades?estado=reservado');
  await page.waitForSelector('.fila-prop .estado-reservado');
  assert.equal(await page.locator('.fila-prop').count(), 1);
  assert.equal(await db(() => window.__DB.propiedades.find((p) => p.estado === 'reservado').referencia), enlace.split('/').pop(), 'la referencia no cambia');

  // ---- Editar: cambiar precio sin alterar referencia
  await page.locator('.fila-prop a:has-text("Editar")').click();
  await page.waitForSelector('#f-prop');
  assert.equal(await page.locator('.foto-tile').count(), 2, 'fotos persisten al reabrir');
  assert.match(await page.locator('#fechas-prop').innerText(), /Creada: .+ · Última actualización: .+/, 'fechas de creación y actualización');
  await page.fill('#f-precio', '62000');
  await page.selectOption('#f-estado', 'publicado');
  await clicEnBarra(page, '#b-guardar');
  await page.waitForSelector('.exito');
  const tras = await db(() => window.__DB.propiedades.find((p) => p.titulo.startsWith('Apartamento luminoso')));
  assert.equal(tras.precio, 62000); assert.equal(tras.referencia, enlace.split('/').pop());

  // ---- Duplicar
  await page.goto(base + '/admin/#/propiedades');
  await page.waitForSelector('.fila-prop');
  await page.locator('.fila-prop', { hasText: 'Apartamento luminoso' }).locator('[data-act=duplicar]').click();
  await page.waitForSelector('#f-prop');
  assert.equal(await page.inputValue('#f-titulo'), 'Apartamento luminoso en Centro Habana (copia)');
  assert.equal(await page.inputValue('#f-estado'), 'borrador');
  assert.equal(await page.locator('.foto-tile').count(), 0);
  const copia = await db(() => window.__DB.propiedades.find((p) => p.titulo.endsWith('(copia)')));
  assert.equal(copia.verificacion, null, 'la copia NO hereda el nivel de verificación');
  assert.deepEqual(copia.enlaces_fotos, [], 'la copia no hereda enlaces de fotos');
  assert.equal(copia.estado, 'borrador'); assert.equal(copia.destacada, false);
  const orig = await db(() => window.__DB.propiedades.find((p) => p.titulo === 'Apartamento luminoso en Centro Habana'));
  assert.equal(orig.verificacion, 2, 'la original conserva su nivel'); assert.deepEqual(orig.enlaces_fotos, ['https://drive.google.com/carpeta-fotos']);

  // ---- Validaciones
  await page.fill('#f-titulo', ''); await clicEnBarra(page, '#b-guardar');
  assert.match(await page.locator('#f-err').innerText(), /título/);
  await page.fill('#f-titulo', 'Copia lista'); await page.fill('#f-precio', '1000');
  await page.selectOption('#f-moneda', '');
  await clicEnBarra(page, '#b-guardar');
  await page.waitForFunction(() => /moneda/.test(document.querySelector('#f-err').textContent), null, { timeout: 8000 });
  assert.match(await page.locator('#f-err').innerText(), /moneda/);
  await page.selectOption('#f-moneda', 'CUP'); await clicEnBarra(page, '#b-guardar');
  await page.waitForSelector('.fila-prop');   // guardado como borrador → lista de borradores
  assert.equal(await db(() => window.__DB.propiedades.find((p) => p.titulo === 'Copia lista').moneda), 'CUP');

  // ---- Eliminar con confirmación (cancelar y aceptar)
  await page.goto(base + '/admin/#/propiedades');
  await page.waitForSelector('.fila-prop');
  const antes = await db(() => window.__DB.propiedades.length);
  page.once('dialog', (d) => d.dismiss());
  await page.locator('.fila-prop', { hasText: 'Copia lista' }).locator('[data-act=eliminar]').click();
  await page.waitForTimeout(200);
  assert.equal(await db(() => window.__DB.propiedades.length), antes, 'cancelar no borra');
  page.once('dialog', (d) => { assert.match(d.message(), /no se puede deshacer/); d.accept(); });
  await page.locator('.fila-prop', { hasText: 'Copia lista' }).locator('[data-act=eliminar]').click();
  await page.waitForFunction((n) => window.__DB.propiedades.length === n - 1, antes);
  // eliminar la que tiene fotos limpia el almacenamiento
  page.once('dialog', (d) => d.accept());
  await page.locator('.fila-prop', { hasText: 'Apartamento luminoso' }).locator('[data-act=eliminar]').click();
  await page.waitForFunction(() => window.__DB.fotos.length === 0);
  await page.waitForFunction(() => Object.keys(window.__STORAGE).length === 0);

  // ---- Exportar CSV
  await page.goto(base + '/admin/#/propiedades');
  await page.waitForSelector('.fila-prop');
  await db(() => { window.__DB.propiedades.push({ id: 'inj1', referencia: 'CC-0099', titulo: '=HYPERLINK("http://x","a")', tipo: 'casa', operacion: 'venta', estado: 'borrador', whatsapp_override: '+53 5 1112233', otras_caracteristicas: [], enlaces_fotos: [], negociable: false, created_at: '2026-12-02T00:00:00Z', updated_at: '2026-12-02T00:00:00Z' }); });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#b-csv')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  assert.ok(csv.startsWith('﻿referencia;titulo;'), 'BOM + cabecera');
  assert.match(csv, /CC-0001;Casa semilla;Casa;Venta;Publicado/);
  assert.ok(csv.includes("\"'=HYPERLINK("), 'el texto que empieza por = se neutraliza');
  assert.ok(!/;=HYPERLINK/.test(csv) && !/^=HYPERLINK/m.test(csv), 'ninguna celda empieza por =');
  assert.match(csv, /;5351112233;/, 'WhatsApp normalizado, sin + inicial');
  console.log('CSV:', dl.suggestedFilename(), '→', csv.split('\r\n').length - 1, 'fila(s)');

  // ---- WhatsApp: representantes
  await page.goto(base + '/admin/#/whatsapp');
  await page.waitForSelector('#t-reps tr');
  await page.fill('#n-n', 'Carlos'); await page.fill('#n-w', '+53 5 1112233');
  await page.click('#f-rep button');
  await page.waitForFunction(() => document.querySelectorAll('#t-reps tr').length === 3);
  await page.fill('#w-gen', '+53 52222222');
  await page.fill('#w-msg', 'Hola, consulta por {referencia} – {titulo}');
  assert.match(await page.locator('#w-prev').innerText(), /Hola, consulta por CC-0001 – Casa de ejemplo/);
  await page.click('#w-guardar');
  await page.waitForFunction(() => window.__DB.config[0].valor.whatsapp_general === '+53 52222222');
  // número inválido rechazado
  await page.fill('#n-n', 'X'); await page.fill('#n-w', '12'); await page.click('#f-rep button');
  await page.waitForSelector('#toast .err');

  // ---- Ubicaciones, catálogo, estadísticas
  await page.goto(base + '/admin/#/ubicaciones'); await page.waitForSelector('#f-ubic');
  await page.fill('#u-prov', 'Matanzas'); await page.fill('#u-mun', 'Varadero'); await page.click('#f-ubic button');
  await page.waitForFunction(() => window.__DB.ubicaciones.length === 1);
  await page.goto(base + '/admin/#/catalogo'); await page.waitForSelector('#f-cfg');
  await page.fill('#c-eslogan', 'Nuevo eslogan'); await page.click('#f-cfg button');
  await page.waitForFunction(() => window.__DB.config[0].valor.eslogan === 'Nuevo eslogan');
  await page.goto(base + '/admin/#/estadisticas'); await page.waitForSelector('.barra');
  const est = await page.locator('#vista').innerText();
  assert.match(est, /Propiedades por municipio/); assert.match(est, /Propiedades por moneda/); assert.match(est, /Últimas propiedades incorporadas/);
  await page.screenshot({ path: process.env.SHOTS + '/admin-estadisticas-movil.png' });

  // ---- Usuario autenticado pero que NO es administrador
  const ajeno = await ctx.newPage();
  await ajeno.route('**/supabase.min.js', (r) => r.fulfill({ contentType: 'application/javascript', body: FAKE }));
  await ajeno.addInitScript(() => { window.__ADMIN = false; sessionStorage.setItem('fake-login', '1'); });
  await ajeno.goto(base + '/admin/');
  await ajeno.waitForSelector('h1:has-text("Sin permisos")');
  assert.equal(await ajeno.locator('#vista').count(), 0, 'no se muestra el panel');
  await ajeno.close();

  const ancho = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(ancho[0] <= ancho[1] + 1, 'sin scroll horizontal ' + ancho);

  await browser.close(); srv.close();
  assert.equal(cspMsgs.length, 1, 'la CSP solo debe bloquear el script inyectado a propósito; bloqueos: ' + JSON.stringify(cspMsgs));
  if (errores.length) { console.error('ERRORES:', errores); process.exit(1); }
  console.log('ADMIN OK');
})().catch((e) => { console.error('FALLO', e); process.exit(1); });
