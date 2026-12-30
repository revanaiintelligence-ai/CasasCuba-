// Chat del cliente: historial de 180 días, filtro de datos personales, límite de ráfagas y llamada a AIProvider.
// Sin límite diario de preguntas. Solo protege contra abuso (ráfagas) y guarda el consumo para estadísticas.
import { clienteActivo, sb } from './cliente-api.mjs';
import { extraerSenal } from './demanda.mjs';

const JSON_CAB = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const FUERA = '[FUERA_DE_TEMA]';
const MSG_FUERA = 'Mi función no me permite hablar de temas generales no relacionados con CasasCuba.';
const MSG_NO_DISP = 'El asistente no está disponible en este momento. Puedes dejar tu solicitud para que CasasCuba te contacte.';
const MAX_CHARS = 1000;
const RAFAGA_MAX = 20; // mensajes por minuto por cliente

function json(obj, status) {
  return new Response(JSON.stringify(obj), { status: status || 200, headers: JSON_CAB });
}

// Sustituye números que parecen carné (11 dígitos) o teléfonos antes de guardar o enviar nada.
export function sanitizar(texto) {
  return String(texto || '')
    .replace(/\b\d{11}\b/g, '[DATO RETIRADO]')
    .replace(/\+?\d[\d\s-]{7,}\d/g, function (m) { return /\d{8,}/.test(m.replace(/\D/g, '')) ? '[DATO RETIRADO]' : m; })
    .trim();
}

async function conversacionActual(env, id) {
  const ahora = new Date().toISOString();
  const r = await sb(env, 'conversaciones?cliente_id=eq.' + id + '&expira_at=gt.' + encodeURIComponent(ahora) +
    '&select=id&order=created_at.desc&limit=1');
  if (r.ok && r.datos && r.datos[0]) return r.datos[0].id;
  const nueva = await sb(env, 'conversaciones', { method: 'POST', body: { cliente_id: id } });
  return nueva.ok && nueva.datos ? nueva.datos[0].id : null;
}

async function ultimosMensajes(env, convId, n) {
  const r = await sb(env, 'mensajes?conversacion_id=eq.' + convId + '&select=rol,contenido,created_at&order=created_at.desc&limit=' + n);
  return r.ok && r.datos ? r.datos.reverse() : [];
}

// Límite diario por cliente (día de Cuba). Cuenta cada intento que llega a la IA para proteger la cuota.
const PREGUNTAS_DIA_MAX = 5;
async function preguntasHoy(env, id) {
  const diaCuba = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Havana' });
  const desde = diaCuba + 'T04:00:00Z';
  const r = await sb(env, 'uso_ia?cliente_id=eq.' + id + '&created_at=gte.' + encodeURIComponent(desde) + '&select=id');
  return r.ok && r.datos ? r.datos.length : 0;
}
async function demasiadasRafagas(env, id) {
  const desde = new Date(Date.now() - 60 * 1000).toISOString();
  const r = await sb(env, 'uso_ia?cliente_id=eq.' + id + '&created_at=gte.' + encodeURIComponent(desde) + '&select=id');
  return r.ok && r.datos && r.datos.length >= RAFAGA_MAX;
}

// GET /api/cliente/chat: historial de los últimos 180 días para mostrar en pantalla.
// Empezar de nuevo: cierra la conversación activa; la siguiente consulta abre una conversación nueva.
export async function reiniciarChat(request, env) {
  const c = await clienteActivo(request, env);
  if (!c) return json({ error: 'Sesión no iniciada.' }, 401);
  const ahora = new Date().toISOString();
  await sb(env, 'conversaciones?cliente_id=eq.' + c.id + '&expira_at=gt.' + encodeURIComponent(ahora), { method: 'PATCH', prefer: 'return=minimal', body: { expira_at: ahora } });
  return json({ ok: true });
}

export async function historial(request, env) {
  const c = await clienteActivo(request, env);
  if (!c) return json({ error: 'Sesión no iniciada.' }, 401);
  const usadas = await preguntasHoy(env, c.id);
  const restantes = Math.max(0, PREGUNTAS_DIA_MAX - usadas);
  const ahora = new Date().toISOString();
  const r = await sb(env, 'conversaciones?cliente_id=eq.' + c.id + '&expira_at=gt.' + encodeURIComponent(ahora) + '&select=id&order=created_at.desc&limit=1');
  if (!r.ok || !r.datos || !r.datos[0]) return json({ mensajes: [], restantes });
  const msgs = await ultimosMensajes(env, r.datos[0].id, 100);
  const todas = await tarjetasPorReferencias(env, [...new Set(msgs.flatMap(function (m) { return m.rol === 'asistente' ? refsEn(m.contenido) : []; }))]);
  return json({ mensajes: msgs.map(function (m) {
    const refs = m.rol === 'asistente' ? refsEn(m.contenido) : [];
    return { rol: m.rol, texto: m.contenido, propiedades: todas.filter(function (t) { return refs.includes(t.referencia); }).slice(0, 6) };
  }), restantes });
}

// POST /api/cliente/chat { mensaje }
// Catálogo público para la asistente: solo propiedades publicadas o reservadas (RLS con la clave pública).
// No se envían direcciones exactas ni datos de contacto.
function sinAcentos(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
async function catalogoPublico(env) {
  const q = 'select=referencia,titulo,tipo,operacion,precio,moneda,municipio,zona,habitaciones,banos,superficie_construida,estado,negociable,publicada_at,enlaces_videos,whatsapp_override,representante:representantes(nombre,whatsapp),fotos(path,thumb_path,principal,orden)' +
    '&fotos.order=principal.desc,orden.asc&fotos.limit=1&estado=in.(publicado,reservado)&order=publicada_at.desc&limit=200';
  try {
    const r = await fetch(env.SUPABASE_URL + '/rest/v1/propiedades?' + q, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + env.SUPABASE_ANON_KEY }
    });
    if (!r.ok) return [];
    const datos = await r.json();
    return Array.isArray(datos) ? datos : [];
  } catch (err) {
    return [];
  }
}
function lineaPropiedad(p) {
  const precio = p.precio != null ? Number(p.precio).toLocaleString('en-US') + ' ' + (p.moneda || '') : 'precio a consultar';
  const partes = [
    p.referencia, p.tipo, p.operacion,
    precio + (p.negociable ? ' (negociable)' : ''),
    [p.municipio, p.zona].filter(Boolean).join(', '),
    p.habitaciones != null ? p.habitaciones + ' hab' : null,
    p.banos != null ? p.banos + ' baños' : null,
    p.superficie_construida ? p.superficie_construida + ' m2' : null,
    p.estado === 'reservado' ? 'reservada' : 'disponible',
    (p.enlaces_videos || [])[0] ? 'video: ' + p.enlaces_videos[0] : null
  ];
  return '- ' + partes.filter(Boolean).join(' | ');
}
// Agentes principales activos (nombre y WhatsApp), leídos de la tabla representantes.
async function agentesActivos(env) {
  try {
    // Yanela coordina las visitas; Rolando las ejecuta, así que el chat solo da el contacto de Yanela.
    const r = await fetch(env.SUPABASE_URL + '/rest/v1/representantes?nombre=eq.Yanela&activo=eq.true&select=nombre,whatsapp&limit=1', {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + env.SUPABASE_ANON_KEY }
    });
    if (!r.ok) return [];
    const d = await r.json();
    return Array.isArray(d) ? d.filter(function (a) { return a.nombre && a.whatsapp; }) : [];
  } catch (x) { return []; }
}
// Añade a la pregunta los datos del catálogo que coinciden con lo que menciona el cliente (municipio o zona).
async function conContexto(env, pregunta) {
  const todas = await catalogoPublico(env);
  const texto = sinAcentos(pregunta);
  const nombres = new Set();
  todas.forEach(function (p) { if (p.municipio) nombres.add(p.municipio); if (p.zona) nombres.add(p.zona); });
  const mencion = [...nombres].filter(function (n) { return texto.includes(sinAcentos(n)); });
  let lista = mencion.length
    ? todas.filter(function (p) { return mencion.includes(p.municipio) || mencion.includes(p.zona); })
    : todas;
  const lineas = [];
  let largo = 0;
  for (const p of lista) {
    const l = lineaPropiedad(p);
    if (lineas.length >= 25 || largo + l.length > 2200) break;
    lineas.push(l);
    largo += l.length + 1;
  }
  const agentes = await agentesActivos(env);
  const textoAgentes = agentes.map(function (a) { return a.nombre + ' (' + a.whatsapp + ')'; }).join(' o ');
  const cabecera = 'DATOS DEL CATÁLOGO PUBLICADO (usa solo estos datos; si ninguno coincide con lo que pide el cliente, dilo y ofrece que un agente de CasasCuba lo confirme). ' +
    'Cuando recomiendes una propiedad, escribe su referencia exacta (CC-####). ' +
    'Si el cliente pide fotos, dale el enlace de la ficha: /p/REFERENCIA (allí están las fotografías). Si pide videos, dale el enlace de video de esa propiedad si aparece en los datos. ' +
    'Puedes compartir esos enlaces, pero tú no generas ni envías imágenes ni vídeos. ' +
    'Si el cliente quiere ver la propiedad o coordinar una visita, dale el contacto de Yanela para coordinar: ' + (textoAgentes || 'consulta el contacto de CasasCuba') + '. No menciones a otros agentes para visitas. No confirmes horarios ni disponibilidad de citas. ' +
    'Trate siempre de usted al cliente: use Usted, Le, Su y las formas verbales de usted. Nunca use tú, te, tu, tus ni formas de tuteo. Para visitas o citas, indique solo a Yanela (nunca a Rolando). Tu objetivo es ayudar a que el cliente avance hacia la compra o el alquiler, sin frenar la conversación.';
  const cuerpo = lineas.length ? lineas.join('\n') : '(No hay propiedades publicadas que coincidan con la consulta.)';
  return { texto: cabecera + cuerpo + '\n\nPREGUNTA DEL CLIENTE:\n' + pregunta, lista: lista.slice(0, lineas.length) };
}

// Tarjetas con foto principal (solo datos públicos).
function fotoPublica(env, fotos) {
  const f = (fotos || [])[0];
  const ruta = f && (f.thumb_path || f.path);
  if (!ruta) return '';
  return String(env.SUPABASE_URL).replace(/\/+$/, '') + '/storage/v1/object/public/fotos/' +
    String(ruta).split('/').map(encodeURIComponent).join('/');
}
function tarjeta(env, p) {
  return {
    referencia: p.referencia, titulo: p.titulo, operacion: p.operacion, precio: p.precio, moneda: p.moneda,
    municipio: p.municipio, zona: p.zona, habitaciones: p.habitaciones, banos: p.banos,
    superficie: p.superficie_construida, foto: fotoPublica(env, p.fotos), video: (p.enlaces_videos || [])[0] || ''
  };
}
function refsEn(texto) {
  return [...new Set(String(texto || '').match(/CC-\d{4,8}/g) || [])];
}
function tarjetasMencionadas(env, lista, respuesta) {
  const refs = refsEn(respuesta);
  return lista.filter(function (p) { return refs.includes(p.referencia); }).slice(0, 6).map(function (p) { return tarjeta(env, p); });
}
async function tarjetasPorReferencias(env, refs) {
  if (!refs.length) return [];
  const q = 'select=referencia,titulo,tipo,operacion,precio,moneda,municipio,zona,habitaciones,banos,superficie_construida,estado,enlaces_videos,fotos(path,thumb_path,principal,orden)' +
    '&fotos.order=principal.desc,orden.asc&fotos.limit=1&estado=in.(publicado,reservado)&referencia=in.(' + refs.join(',') + ')';
  try {
    const r = await fetch(env.SUPABASE_URL + '/rest/v1/propiedades?' + q, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + env.SUPABASE_ANON_KEY }
    });
    if (!r.ok) return [];
    const datos = await r.json();
    return Array.isArray(datos) ? datos.map(function (p) { return tarjeta(env, p); }) : [];
  } catch (err) {
    return [];
  }
}

// Señal anónima: sin cliente ni texto. Si falla, el chat sigue funcionando.
async function registrarDemanda(env, pregunta, respuesta) {
  if (respuesta === MSG_FUERA) return;
  const senal = extraerSenal(pregunta);
  if (!senal) return;
  try {
    await sb(env, 'demanda_senales', { method: 'POST', prefer: 'return=minimal', body: senal });
  } catch (err) { /* estadística opcional */ }
}

export async function responder(request, env) {
  const c = await clienteActivo(request, env);
  if (!c) return json({ error: 'Sesión no iniciada.' }, 401);
  let d;
  try { d = await request.json(); } catch (err) { return json({ error: 'Solicitud no válida.' }, 400); }
  const original = String(d && d.mensaje || '').trim();
  if (!original || original.length > MAX_CHARS) return json({ error: 'Escribe un mensaje de hasta ' + MAX_CHARS + ' caracteres.' }, 400);
  if (await demasiadasRafagas(env, c.id)) return json({ error: 'Espera un momento antes de enviar otro mensaje.' }, 429);
  if ((await preguntasHoy(env, c.id)) >= PREGUNTAS_DIA_MAX) return json({ error: 'Ya usó sus ' + PREGUNTAS_DIA_MAX + ' preguntas de hoy. Vuelva mañana o deje su solicitud para que CasasCuba le contacte.' }, 429);

  const limpio = sanitizar(original);
  const convId = await conversacionActual(env, c.id);
  if (!convId) return json({ error: 'No se pudo abrir la conversación. Inténtalo más tarde.' }, 502);
  const previos = await ultimosMensajes(env, convId, 10);

  const ctx = await conContexto(env, limpio);
  // Idioma elegido por el cliente en el botón ES/EN del chat.
  const idioma = d && d.idioma === 'en' ? 'en' : 'es';
  const instruccionIdioma = idioma === 'en'
    ? 'IDIOMA DE RESPUESTA: el cliente eligió inglés. Responda SIEMPRE en inglés, con el mismo tono cortés (formal, usted). Mantenga en español los nombres propios, municipios, zonas y referencias de propiedades. Los precios y superficies pueden darse como en la ficha.\n\n'
    : 'IDIOMA DE RESPUESTA: responda en español, trato de usted.\n\n';
  let texto = '';
  let consumo = { entrada: 0, salida: 0 };
  let modelo = 'desconocido';
  try {
    // Enlace interno (service binding) si existe; si no, la URL pública de AIProvider.
    const llamar = env.AIPROVIDER && typeof env.AIPROVIDER.fetch === 'function' ? env.AIPROVIDER.fetch.bind(env.AIPROVIDER) : fetch;
    const destino = env.AIPROVIDER && typeof env.AIPROVIDER.fetch === 'function' ? 'https://aiprovider/v1/texto' : env.AIPROVIDER_URL + '/v1/texto';
    const r = await llamar(destino, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-aiprovider-token': env.AIPROVIDER_TOKEN },
      body: JSON.stringify({
        asistente: 'casascuba-cliente',
        entrada: instruccionIdioma + ctx.texto,
        historial: previos.map(function (m) { return { rol: m.rol, texto: m.contenido }; })
      })
    });
    const datos = await r.json().catch(function () { return {}; });
    if (!r.ok) {
      // Registra también los intentos fallidos para medir el uso real de la cuota.
      const codigoProv = (String(datos.error || '').match(/estado (\d{3})/) || [])[1];
      const resultado = codigoProv === '429' ? 'cuota' : codigoProv === '503' ? 'saturado' : 'error';
      await sb(env, 'uso_ia', { method: 'POST', prefer: 'return=minimal', body: {
        cliente_id: c.id, proveedor: 'gemini', modelo: 'gemini-3.6-flash',
        tokens_entrada: 0, tokens_salida: 0, resultado: resultado, detalle: String(datos.error || '').slice(0, 300)
      } });
      return json({ error: MSG_NO_DISP + ' Detalle: ' + (datos.error || 'sin detalle') + ' (código ' + r.status + ')' }, 503);
    }
    texto = String(datos.texto || '').trim();
    consumo = datos.consumo || consumo;
    modelo = datos.modelo || modelo;
  } catch (err) {
    return json({ error: MSG_NO_DISP }, 503);
  }
  if (!texto) return json({ error: MSG_NO_DISP }, 503);
  const respuesta = texto.indexOf(FUERA) >= 0 ? MSG_FUERA : texto;

  await sb(env, 'mensajes', { method: 'POST', prefer: 'return=minimal', body: [
    { conversacion_id: convId, rol: 'usuario', contenido: limpio },
    { conversacion_id: convId, rol: 'asistente', contenido: respuesta }
  ] });
  await sb(env, 'uso_ia', { method: 'POST', prefer: 'return=minimal', body: {
    cliente_id: c.id, proveedor: 'gemini', modelo: modelo, resultado: 'ok',
    tokens_entrada: consumo.entrada || 0, tokens_salida: consumo.salida || 0
  } });
  await registrarDemanda(env, limpio, respuesta);
  await sb(env, 'clientes?id=eq.' + c.id, { method: 'PATCH', prefer: 'return=minimal', body: { ultima_actividad: new Date().toISOString() } });
  return json({ respuesta: respuesta, propiedades: tarjetasMencionadas(env, ctx.lista, respuesta) });
}
