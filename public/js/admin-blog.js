// Editor de artículos del blog (panel privado). Usa la sesión de administrador de /admin/.
// Las políticas de la base de datos solo permiten escribir a administradoras (is_admin()).
import { renderArticulo, slugify, revisarArticulo, escapeHtml } from '/js/blog-core.mjs';
import { ORIGINALES } from '/js/blog-originales.mjs';

const ENV = window.CC_ENV || {};
const app = document.getElementById('app');
let sb = null;
let vista = { modo: 'lista', estado: '' };
let A = null;          // artículo en edición
let vistaPrevia = false;

function toast(t) {
  const el = document.getElementById('toast');
  el.textContent = t; el.classList.add('visible');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('visible'), 3000);
}
const e = (s) => escapeHtml(s == null ? '' : String(s));
const $ = (sel, root = app) => root.querySelector(sel);

function fechaCorta(s) { try { return new Date(s).toLocaleDateString('es-CU', { dateStyle: 'medium' }); } catch (x) { return ''; } }

// ---------- imágenes ----------
async function reducir(file) {
  const img = await createImageBitmap(file);
  const escala = Math.min(1, 1600 / img.width);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * escala); c.height = Math.round(img.height * escala);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
}
async function subirImagen(file, carpeta) {
  const blob = await reducir(file);
  const nombre = Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
  const ruta = 'blog/' + carpeta + '/' + nombre;
  const { error } = await sb.storage.from('fotos').upload(ruta, blob, { contentType: 'image/jpeg', upsert: false });
  if (error) throw error;
  return ruta;
}
function carpetaActual() { return A.slug || ('nuevo-' + (A._tmp = A._tmp || Math.random().toString(36).slice(2, 8))); }
function urlPublica(ruta) { return ENV.supabaseUrl.replace(/\/+$/, '') + '/storage/v1/object/public/fotos/' + ruta.split('/').map(encodeURIComponent).join('/'); }

// ---------- datos ----------
async function cargarLista() {
  let q = sb.from('articulos').select('id,slug,titulo,estado,idioma,publicado_at,updated_at').order('updated_at', { ascending: false });
  if (vista.estado) q = q.eq('estado', vista.estado);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
async function cargarArticulo(id) {
  const { data, error } = await sb.from('articulos').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}
async function slugLibre(base, id) {
  let s = base || 'articulo', n = 2;
  for (;;) {
    const { data } = await sb.from('articulos').select('id').eq('slug', s).limit(1);
    if (!data || !data.length || data[0].id === id) return s;
    s = base + '-' + n++;
  }
}

// ---------- lista ----------
async function pintarLista() {
  const filas = await cargarLista();
  const html = filas.map((a) => `
    <button type="button" class="fila-art" data-id="${e(a.id)}">
      <strong>${e(a.titulo)}</strong>
      <span class="mini">${e(a.estado)} · ${a.idioma === 'en' ? 'English' : 'Español'} · ${a.publicado_at ? 'publicado ' + e(fechaCorta(a.publicado_at)) : 'sin publicar'}</span>
    </button>`).join('');
  app.innerHTML = `
    <header class="cab-adm"><a href="/admin/">← Panel</a><h1>Blog</h1></header>
    <section class="bloque-adm">
      <div class="acciones-adm">
        <button type="button" class="btn" id="b-nuevo">+ Nuevo artículo</button>
        <button type="button" class="btn btn-sec" id="b-importar">Importar los ${ORIGINALES.length} artículos actuales</button>
      </div>
      <div class="filtros-adm">
        ${['', 'borrador', 'publicado', 'retirado'].map((x) => `<button type="button" class="pill ${vista.estado === x ? 'pill-oro' : ''}" data-estado="${x}">${x ? x : 'Todos'}</button>`).join('')}
      </div>
      ${html || '<p class="ayuda">No hay artículos todavía.</p>'}
    </section>`;
  app.querySelectorAll('.fila-art').forEach((b) => b.addEventListener('click', () => abrir(b.dataset.id)));
  app.querySelectorAll('[data-estado]').forEach((b) => b.addEventListener('click', () => { vista.estado = b.dataset.estado; pintarLista(); }));
  $('#b-nuevo').addEventListener('click', () => { A = nuevo(); vista.modo = 'editor'; pintarEditor(); });
  $('#b-importar').addEventListener('click', importar);
}

function nuevo() {
  return { id: null, slug: '', titulo: '', idioma: 'es', meta_descripcion: '', entradilla: '', portada_path: null, portada_alt: '', cuerpo: [], estado: 'borrador', publicado_at: null };
}

async function abrir(id) {
  try { A = await cargarArticulo(id); vista.modo = 'editor'; pintarEditor(); }
  catch (x) { toast('No se pudo abrir: ' + x.message); }
}

// ---------- editor ----------
function bloqueHtml(b, i, n) {
  const esP = b.tipo !== 'subtitulo';
  return `
  <div class="bloque-ed" data-i="${i}">
    <div class="barra-ed">
      <select data-k="tipo" aria-label="Tipo de bloque">
        <option value="parrafo" ${esP ? 'selected' : ''}>Párrafo</option>
        <option value="subtitulo" ${!esP ? 'selected' : ''}>Subtítulo</option>
      </select>
      <button type="button" class="btn-ico" data-mov="-1" ${i === 0 ? 'disabled' : ''} aria-label="Subir">▲</button>
      <button type="button" class="btn-ico" data-mov="1" ${i === n - 1 ? 'disabled' : ''} aria-label="Bajar">▼</button>
      <button type="button" class="btn-ico" data-borrar aria-label="Quitar bloque">✕</button>
    </div>
    <textarea data-k="texto" rows="${esP ? 5 : 1}" placeholder="${esP ? 'Escriba el párrafo. Para enlaces use [texto](/catalogo/)' : 'Subtítulo'}">${e(b.texto)}</textarea>
    ${esP ? `
    <div class="imagen-ed">
      ${b.imagen_path ? `
        <figure><img src="${e(urlPublica(b.imagen_path))}" alt="" class="mini-foto"></figure>
        <input data-k="imagen_alt" placeholder="Texto alternativo (obligatorio)" value="${e(b.imagen_alt)}">
        <input data-k="pie" placeholder="Pie de foto (opcional)" value="${e(b.pie)}">
        <button type="button" class="btn btn-sec btn-peq" data-quitar-img>Quitar imagen</button>` : `
        <label class="btn btn-sec btn-peq">📷 Añadir imagen aquí<input type="file" accept="image/*" data-img hidden></label>`}
    </div>` : ''}
  </div>`;
}

function pintarEditor() {
  const cuerpo = A.cuerpo || [];
  const dir = A.slug ? `Dirección: /blog/${e(A.slug)}/` : 'La dirección se crea al guardar por primera vez.';
  app.innerHTML = `
    <header class="cab-adm"><a href="#" id="volver">← Artículos</a><h1>${A.id ? 'Editar artículo' : 'Nuevo artículo'}</h1></header>
    <section class="bloque-adm">
      <label>Título<input id="f-titulo" value="${e(A.titulo)}" maxlength="200"></label>
      <p class="ayuda">${dir}</p>
      <label>Idioma
        <select id="f-idioma"><option value="es" ${A.idioma !== 'en' ? 'selected' : ''}>Español</option><option value="en" ${A.idioma === 'en' ? 'selected' : ''}>English</option></select>
      </label>
      <label>Descripción breve para buscadores<textarea id="f-meta" rows="2" maxlength="300">${e(A.meta_descripcion)}</textarea></label>
      <label>Entradilla (opcional)<textarea id="f-entradilla" rows="3">${e(A.entradilla)}</textarea></label>
      <div class="portada-ed">
        ${A.portada_path ? `<img src="${e(urlPublica(A.portada_path))}" alt="" class="mini-foto">` : ''}
        <label class="btn btn-sec btn-peq">🖼 ${A.portada_path ? 'Cambiar portada' : 'Añadir portada'}<input type="file" accept="image/*" id="f-portada" hidden></label>
        <input id="f-portada-alt" placeholder="Texto alternativo de la portada" value="${e(A.portada_alt)}">
      </div>
      <h2>Contenido</h2>
      ${cuerpo.map((b, i) => bloqueHtml(b, i, cuerpo.length)).join('')}
      <div class="acciones-adm">
        <button type="button" class="btn btn-sec" data-add="parrafo">+ Párrafo</button>
        <button type="button" class="btn btn-sec" data-add="subtitulo">+ Subtítulo</button>
      </div>
      <div class="avisos-ed" id="avisos" role="status"></div>
      <div class="barra-guardar">
        <button type="button" class="btn btn-sec" id="b-guardar">Guardar borrador</button>
        <button type="button" class="btn btn-sec" id="b-vista">${vistaPrevia ? 'Ocultar vista previa' : 'Vista previa'}</button>
        ${A.estado === 'publicado'
          ? '<button type="button" class="btn btn-sec" id="b-retirar">Retirar</button>'
          : '<button type="button" class="btn" id="b-publicar">Publicar</button>'}
      </div>
      ${vistaPrevia ? `<article class="vista-previa">${renderArticulo(A, { base: ENV.supabaseUrl })}</article>` : ''}
    </section>`;
  enlazarEditor();
}

function leerCampos() {
  A.titulo = $('#f-titulo').value.trim();
  A.idioma = $('#f-idioma').value;
  A.meta_descripcion = $('#f-meta').value.trim();
  A.entradilla = $('#f-entradilla').value.trim();
  A.portada_alt = $('#f-portada-alt').value.trim();
  app.querySelectorAll('.bloque-ed').forEach((el, i) => {
    const b = A.cuerpo[i];
    b.tipo = el.querySelector('[data-k="tipo"]').value;
    b.texto = el.querySelector('[data-k="texto"]').value.trim();
    const alt = el.querySelector('[data-k="imagen_alt"]'), pie = el.querySelector('[data-k="pie"]');
    if (alt) b.imagen_alt = alt.value.trim();
    if (pie) b.pie = pie.value.trim();
    if (b.tipo === 'subtitulo') { delete b.imagen_path; delete b.imagen_alt; delete b.pie; }
  });
  A.cuerpo = A.cuerpo.filter((b) => b.texto || b.imagen_path);
}

function enlazarEditor() {
  $('#volver').addEventListener('click', (ev) => { ev.preventDefault(); vista.modo = 'lista'; vistaPrevia = false; pintarLista(); });
  app.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => { leerCampos(); A.cuerpo.push({ tipo: b.dataset.add, texto: '' }); pintarEditor(); }));
  app.querySelectorAll('.bloque-ed').forEach((el) => {
    const i = Number(el.dataset.i);
    el.querySelectorAll('[data-mov]').forEach((b) => b.addEventListener('click', () => {
      leerCampos(); const j = i + Number(b.dataset.mov);
      [A.cuerpo[i], A.cuerpo[j]] = [A.cuerpo[j], A.cuerpo[i]]; pintarEditor();
    }));
    const borrar = el.querySelector('[data-borrar]');
    if (borrar) borrar.addEventListener('click', () => { leerCampos(); A.cuerpo.splice(i, 1); pintarEditor(); });
    const quitar = el.querySelector('[data-quitar-img]');
    if (quitar) quitar.addEventListener('click', () => { leerCampos(); delete A.cuerpo[i].imagen_path; delete A.cuerpo[i].imagen_alt; delete A.cuerpo[i].pie; pintarEditor(); });
    const img = el.querySelector('[data-img]');
    if (img) img.addEventListener('change', async () => {
      if (!img.files[0]) return;
      leerCampos();
      try { toast('Subiendo imagen…'); A.cuerpo[i].imagen_path = await subirImagen(img.files[0], carpetaActual()); A.cuerpo[i].imagen_alt = ''; pintarEditor(); toast('Imagen añadida. Escriba su texto alternativo.'); }
      catch (x) { toast('No se pudo subir la imagen: ' + x.message); }
    });
  });
  const portada = $('#f-portada');
  portada.addEventListener('change', async () => {
    if (!portada.files[0]) return;
    leerCampos();
    try { toast('Subiendo portada…'); A.portada_path = await subirImagen(portada.files[0], carpetaActual()); pintarEditor(); }
    catch (x) { toast('No se pudo subir la portada: ' + x.message); }
  });
  $('#b-guardar').addEventListener('click', () => guardar(null));
  $('#b-vista').addEventListener('click', () => { leerCampos(); vistaPrevia = !vistaPrevia; pintarEditor(); });
  const pub = $('#b-publicar'); if (pub) pub.addEventListener('click', () => guardar('publicado'));
  const ret = $('#b-retirar'); if (ret) ret.addEventListener('click', () => guardar('retirado'));
  mostrarAvisos();
}

function mostrarAvisos() {
  const av = revisarArticulo(A);
  $('#avisos').innerHTML = av.length ? '<ul>' + av.map((x) => `<li>${e(x)}</li>`).join('') + '</ul>' : '<p class="ayuda">Todo listo para publicar.</p>';
}

async function guardar(estadoNuevo) {
  leerCampos();
  if (!A.titulo) { toast('Falta el título.'); return; }
  if (estadoNuevo === 'publicado') {
    const av = revisarArticulo(A);
    if (av.length) { mostrarAvisos(); toast('Revise los avisos antes de publicar.'); return; }
    if (!window.confirm('¿Publicar este artículo? Quedará visible en la web.')) return;
  }
  if (estadoNuevo === 'retirado' && !window.confirm('¿Retirar este artículo de la web?')) return;
  if (!A.slug || (estadoNuevo === null && !A.id)) A.slug = await slugLibre(slugify(A.titulo), A.id);
  const estado = estadoNuevo || A.estado;
  const fila = {
    slug: A.slug, titulo: A.titulo, idioma: A.idioma, meta_descripcion: A.meta_descripcion, entradilla: A.entradilla,
    portada_path: A.portada_path, portada_alt: A.portada_alt, cuerpo: A.cuerpo, estado,
    publicado_at: estado === 'publicado' ? (A.publicado_at || new Date().toISOString()) : A.publicado_at
  };
  try {
    if (A.id) {
      const { error } = await sb.from('articulos').update(fila).eq('id', A.id);
      if (error) throw error;
    } else {
      const { data, error } = await sb.from('articulos').insert(fila).select('id,publicado_at').single();
      if (error) throw error;
      A.id = data.id; A.publicado_at = data.publicado_at;
    }
    A.estado = estado; A.publicado_at = fila.publicado_at;
    toast(estado === 'publicado' ? 'Publicado.' : (estado === 'retirado' ? 'Retirado de la web.' : 'Borrador guardado.'));
    pintarEditor();
  } catch (x) { toast('No se pudo guardar: ' + x.message); }
}

// ---------- importación de los artículos actuales ----------
async function importar() {
  if (!window.confirm(`¿Importar los ${ORIGINALES.length} artículos actuales a la base de datos? Los que ya existan no se cambian.`)) return;
  const base = Date.now();
  let nuevos = 0;
  for (let i = 0; i < ORIGINALES.length; i++) {
    const o = ORIGINALES[i];
    const fila = { ...o, estado: 'publicado', publicado_at: new Date(base - i * 60000).toISOString() };
    toast(`Importando ${i + 1} de ${ORIGINALES.length}…`);
    const { data, error } = await sb.from('articulos').upsert(fila, { onConflict: 'slug', ignoreDuplicates: true }).select('id');
    if (error) { toast('Error en ' + o.slug + ': ' + error.message); return; }
    if (data && data.length) nuevos++;
  }
  toast(`Listo: ${nuevos} importados. Los ya existentes no se tocaron.`);
  pintarLista();
}

// ---------- arranque ----------
async function arrancar() {
  if (!window.supabase || !ENV.supabaseUrl || !ENV.anonKey) { app.innerHTML = '<div class="login"><h1>Falta configurar la conexión</h1></div>'; return; }
  sb = window.supabase.createClient(ENV.supabaseUrl, ENV.anonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  const s = await sb.auth.getSession();
  if (!s.data || !s.data.session) {
    app.innerHTML = '<div class="login"><h1>Inicia sesión</h1><p>Entra primero en el <a href="/admin/">panel</a> con tu cuenta de administrador.</p></div>';
    return;
  }
  try { await pintarLista(); }
  catch (x) { app.innerHTML = `<div class="login"><h1>Sin acceso</h1><p>${e(x.message)}</p><p><a href="/admin/">Volver al panel</a></p></div>`; }
}
arrancar();
