// Página "Visitas" del panel: lee /api/visitas (solo administradoras) y dibuja la gráfica.
const ENV = window.CC_ENV || {};
const app = document.getElementById('app');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PANEL_CF = 'https://dash.cloudflare.com/c4e5c1719d34e6d1c975472ed98c0aa8/web-analytics';
const numero = (n) => Number(n || 0).toLocaleString('es-CU');
const fechaCorta = (s) => { const [a, m, d] = String(s).split('-'); return d && m ? d + '/' + m : s; };

function grafica(diario) {
  if (!diario.length) return '<p class="nota">Todavía no hay visitas registradas en este período.</p>';
  const W = 640, H = 220, pad = 28;
  const max = Math.max(...diario.map((d) => d.visitas), 1);
  const bw = (W - pad * 2) / diario.length;
  const barras = diario.map((d, i) => {
    const h = (d.visitas / max) * (H - pad * 2);
    const x = pad + i * bw + bw * 0.15;
    const y = H - pad - h;
    return '<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw * 0.7).toFixed(1) +
      '" height="' + h.toFixed(1) + '" rx="2" fill="var(--oro)"><title>' + esc(fechaCorta(d.fecha)) + ': ' + numero(d.visitas) + '</title></rect>';
  }).join('');
  const eje = '<line x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '" stroke="var(--linea)"/>';
  const etiquetas = '<text x="' + pad + '" y="' + (H - 8) + '" font-size="12" fill="var(--texto-suave)">' + esc(fechaCorta(diario[0].fecha)) + '</text>' +
    '<text x="' + (W - pad) + '" y="' + (H - 8) + '" font-size="12" text-anchor="end" fill="var(--texto-suave)">' + esc(fechaCorta(diario[diario.length - 1].fecha)) + '</text>' +
    '<text x="' + (pad - 4) + '" y="' + (pad + 4) + '" font-size="12" text-anchor="end" fill="var(--texto-suave)">' + numero(max) + '</text>';
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Visitas por día">' + eje + barras + etiquetas + '</svg>';
}

function tabla(titulo, filas, clave, total) {
  if (!filas.length) return '<section><h2>' + titulo + '</h2><p class="nota">Sin datos todavía.</p></section>';
  const cuerpo = filas.map((f) => {
    const pct = total ? Math.round((f.visitas / total) * 100) : 0;
    return '<tr><td>' + esc(f[clave]) + '</td><td class="cifra">' + numero(f.visitas) + '</td><td class="cifra">' + pct + '%</td></tr>';
  }).join('');
  return '<section><h2>' + titulo + '</h2><div class="tabla-wrap"><table><thead><tr><th>' + (clave === 'fuente' ? 'Origen' : 'País') +
    '</th><th class="cifra">Visitas</th><th class="cifra">%</th></tr></thead><tbody>' + cuerpo + '</tbody></table></div></section>';
}

function tablaPaginas(filas, total) {
  if (!filas.length) return '<section><h2>A qué páginas entran</h2><p class="nota">Sin datos todavía.</p></section>';
  const cuerpo = filas.map((f) => {
    const pct = total ? Math.round((f.visitas / total) * 100) : 0;
    return '<tr><td>' + esc(f.pagina) + '</td><td class="cifra">' + numero(f.visitas) + '</td><td class="cifra">' + pct + '%</td></tr>';
  }).join('');
  return '<section><h2>A qué páginas entran</h2><div class="tabla-wrap"><table><thead><tr><th>Página</th><th class="cifra">Visitas</th><th class="cifra">%</th></tr></thead><tbody>' + cuerpo + '</tbody></table></div></section>';
}

function pintar(datos, dias) {
  const botones = [7, 30, 90].map((n) =>
    '<button class="btn btn-sec btn-peq" data-dias="' + n + '"' + (n === dias ? ' aria-pressed="true"' : '') + '>' + n + ' días</button>').join(' ');
  app.innerHTML =
    '<header class="a-top"><a class="btn btn-sec btn-peq" href="/admin/">← Panel</a><span class="marca-texto">Visitas <em style="font-style:normal">del sitio</em></span><span class="sp"></span></header>' +
    '<main class="a-main visitas">' +
    '<div class="visitas-controles">' + botones + ' <a class="btn btn-sec btn-peq" href="' + PANEL_CF + '" target="_blank" rel="noopener">Ver en Cloudflare Analytics ↗</a></div>' +
    '<p class="nota">Cargas de página registradas por Cloudflare Web Analytics en los últimos ' + dias + ' días (' +
    esc(fechaCorta((datos.rango || {}).desde ? datos.rango.desde.slice(0, 10) : '')) + ' a hoy). Total: <strong>' + numero(datos.total) + '</strong>.</p>' +
    '<section><h2>Visitas por día</h2>' + grafica(datos.diario) + '</section>' +
    tabla('De dónde vienen', datos.origenes, 'fuente', datos.total) +
    tabla('Desde qué países', datos.paises, 'pais', datos.total) +
    tablaPaginas(datos.paginas || [], datos.total) +
    '<p class="nota">Los datos se actualizan al cargar la página. Para más detalle, abra el panel de Cloudflare Web Analytics.</p>' +
    '</main>';
  app.querySelectorAll('[data-dias]').forEach((b) => b.addEventListener('click', () => cargar(Number(b.dataset.dias))));
}

function mensaje(texto) {
  app.innerHTML = '<main style="padding:24px;max-width:600px;margin:0 auto"><p>' + esc(texto) + '</p><p><a class="btn btn-sec" href="/admin/">Ir al panel</a></p></main>';
}

async function cargar(dias = 30) {
  app.innerHTML = '<p class="cargando">Cargando visitas…</p>';
  const sb = window.supabase.createClient(ENV.supabaseUrl, ENV.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const { data } = await sb.auth.getSession();
  const token = data && data.session && data.session.access_token;
  if (!token) return mensaje('Para ver las visitas, primero inicie sesión en el panel.');
  let r;
  try {
    r = await fetch('/api/visitas?dias=' + dias, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
  } catch {
    return mensaje('No se pudo conectar. Revise su conexión e intente de nuevo.');
  }
  if (r.status === 401 || r.status === 403) return mensaje('Su sesión no tiene permiso para ver las visitas.');
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) return mensaje('Cloudflare no devolvió los datos en este momento. Intente más tarde.');
  pintar(datos, dias);
}

cargar(30);
