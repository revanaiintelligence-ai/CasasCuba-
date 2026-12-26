// Herramientas del servidor MCP de CasasCuba.
// Fase 1 (lectura): buscar_propiedades, ver_propiedad, enlace_whatsapp, revisar_catalogo.
// Fase 2 (cambios): crear_borrador, actualizar_descripcion, cambiar_precio, cambiar_estado, confirmar_cambio.
// Reglas: no se exponen ubicacion_exacta, clientes, conversaciones ni mensajes; no se borran propiedades;
// no se toca el nivel de verificación; no se convierten monedas; no se suben fotos; no se inventan datos.
// Cada cambio se propone primero (valor anterior y nuevo) y solo se guarda con confirmar_cambio.
import { cabeceras } from '../data.mjs';
import { DEFINICIONES_BLOG, ejecutarBlog, confirmarArticulo } from './blog.mjs';
import { DEFINICIONES_FOTOS, NOMBRES_FOTOS, ejecutarFotos, confirmarFotos } from './fotos.mjs';
import { DEFINICIONES_CATALOGO, NOMBRES_CATALOGO, ejecutarCatalogo, confirmarSolicitudes } from './catalogo.mjs';

const NOMBRES_BLOG = new Set(DEFINICIONES_BLOG.map((d) => d.name));

const COLUMNAS = 'referencia,titulo,tipo,operacion,precio,moneda,municipio,zona,habitaciones,banos,superficie_construida,estado,negociable,descripcion,updated_at';
const TIPOS_VALIDOS = ['casa','casa_semi','biplanta','apartamento','penthouse','duplex','villa','mansion','edificio','terreno','local','oficina','hostal','finca','otro'];
const ESTADOS_VALIDOS = ['borrador','pendiente','publicado','reservado','vendido','alquilado','retirado'];
const MONEDAS_VALIDAS = ['USD','EUR','MLC','CUP'];
const REF_RE = /^CC-\d{4,8}$/;
const T_PENDIENTE = 600; // segundos que una propuesta sigue vigente

const DEFINICIONES_PROPIEDADES = [
  {
    name: 'buscar_propiedades',
    description: 'Busca propiedades del catálogo. Todos los filtros son opcionales. Devuelve datos públicos (sin ubicación exacta).',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      municipio: { type: 'string', maxLength: 80 },
      zona: { type: 'string', maxLength: 80 },
      tipo: { type: 'string', enum: TIPOS_VALIDOS },
      operacion: { type: 'string', enum: ['venta', 'alquiler'] },
      precio_min: { type: 'number', minimum: 0 },
      precio_max: { type: 'number', minimum: 0 },
      moneda: { type: 'string', enum: MONEDAS_VALIDAS },
      habitaciones_min: { type: 'integer', minimum: 0 },
      estado: { type: 'string', enum: ESTADOS_VALIDOS },
      limite: { type: 'integer', minimum: 1, maximum: 50 }
    } }
  },
  {
    name: 'ver_propiedad',
    description: 'Muestra una propiedad por su referencia (por ejemplo CC-0001).',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: {
      referencia: { type: 'string', maxLength: 20 }
    } }
  },
  {
    name: 'enlace_whatsapp',
    description: 'Devuelve el enlace de WhatsApp de la ficha pública y el del representante de una propiedad.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: {
      referencia: { type: 'string', maxLength: 20 }
    } }
  },
  {
    name: 'revisar_catalogo',
    description: 'Revisa el catálogo y lista problemas: descripciones vacías o muy cortas, precios vacíos, publicadas sin foto, y datos que se contradicen (por ejemplo terreno con habitaciones).',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} }
  },
  {
    name: 'crear_borrador',
    description: 'Propone un borrador nuevo (estado borrador, sin fotos ni nivel de verificación). No guarda nada hasta llamar a confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['titulo', 'tipo', 'operacion', 'municipio', 'precio', 'moneda'], properties: {
      titulo: { type: 'string', minLength: 3, maxLength: 150 },
      tipo: { type: 'string', enum: TIPOS_VALIDOS },
      operacion: { type: 'string', enum: ['venta', 'alquiler'] },
      municipio: { type: 'string', minLength: 2, maxLength: 80 },
      zona: { type: 'string', maxLength: 80 },
      precio: { type: 'number', exclusiveMinimum: 0 },
      moneda: { type: 'string', enum: MONEDAS_VALIDAS },
      habitaciones: { type: 'integer', minimum: 0 },
      banos: { type: 'integer', minimum: 0 },
      superficie_construida: { type: 'number', minimum: 0 },
      descripcion: { type: 'string', maxLength: 4000 }
    } }
  },
  {
    name: 'actualizar_descripcion',
    description: 'Propone un nuevo texto de descripción para una propiedad. Muestra el anterior y el nuevo; se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia', 'descripcion'], properties: {
      referencia: { type: 'string', maxLength: 20 },
      descripcion: { type: 'string', maxLength: 4000 }
    } }
  },
  {
    name: 'cambiar_precio',
    description: 'Propone un nuevo precio (la moneda no se cambia). Muestra el anterior y el nuevo; se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia', 'precio'], properties: {
      referencia: { type: 'string', maxLength: 20 },
      precio: { type: 'number', exclusiveMinimum: 0 }
    } }
  },
  {
    name: 'cambiar_estado',
    description: 'Propone un nuevo estado. Si se pasa a publicado, la ficha pasa a ser visible al público. Se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia', 'estado'], properties: {
      referencia: { type: 'string', maxLength: 20 },
      estado: { type: 'string', enum: ESTADOS_VALIDOS }
    } }
  },
  {
    name: 'confirmar_cambio',
    description: 'Guarda una propuesta de cambio (crear_borrador, actualizar_descripcion, cambiar_precio o cambiar_estado) usando el id que devolvió. Solo se aplica si el valor anterior no ha cambiado.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: {
      id: { type: 'string', pattern: '^[A-Za-z0-9_-]{20,64}$' }
    } }
  }
];

export const DEFINICIONES = [...DEFINICIONES_PROPIEDADES, ...DEFINICIONES_BLOG, ...DEFINICIONES_FOTOS, ...DEFINICIONES_CATALOGO];

// ---------- acceso a Supabase con el token del administrador (RLS aplica) ----------
function base(env) { return String(env.SUPABASE_URL || '').replace(/\/+$/, ''); }

async function rest(env, token, ruta, opts = {}) {
  const res = await fetch(base(env) + '/rest/v1/' + ruta, {
    method: opts.metodo || 'GET',
    headers: {
      ...cabeceras(env.SUPABASE_ANON_KEY),
      Authorization: 'Bearer ' + token,
      ...(opts.cuerpo !== undefined ? { 'Content-Type': 'application/json', Prefer: 'return=representation' } : {})
    },
    body: opts.cuerpo !== undefined ? JSON.stringify(opts.cuerpo) : undefined
  });
  if (!res.ok) throw new Error('La base de datos no aceptó la operación (' + res.status + ').');
  return res.status === 204 ? [] : res.json();
}

function enc(v) { return encodeURIComponent(String(v)); }
function soloNumero(n) { return String(n || '').replace(/\D/g, ''); }
function exigirRef(ref) {
  if (!REF_RE.test(String(ref || ''))) throw new Error('Referencia no válida (formato CC-0001).');
  return String(ref);
}

function resumen(p) {
  return {
    referencia: p.referencia, titulo: p.titulo, tipo: p.tipo, operacion: p.operacion,
    precio: p.precio, moneda: p.moneda, municipio: p.municipio, zona: p.zona,
    habitaciones: p.habitaciones, banos: p.banos, superficie_construida: p.superficie_construida,
    estado: p.estado, negociable: p.negociable
  };
}

async function leerPropiedad(env, token, ref, columnas = 'id,referencia,titulo,precio,moneda,estado,descripcion,tipo,habitaciones') {
  const filas = await rest(env, token, 'propiedades?select=' + columnas + '&referencia=eq.' + enc(ref) + '&limit=1');
  return filas[0] || null;
}

// ---------- registro de cambios ----------
async function registrarAuditoria(env, token, datos) {
  try {
    await rest(env, token, 'mcp_auditoria', { metodo: 'POST', cuerpo: { ...datos, resultado: 'ok' } });
    return true;
  } catch { return false; }
}

// ---------- propuestas pendientes (KV) ----------
function idPropuesta() {
  const b = new Uint8Array(24); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]);
}

async function guardarPropuesta(env, acceso, p) {
  const id = idPropuesta();
  const reg = { ...p, userId: acceso.userId, exp: Math.floor(Date.now() / 1000) + T_PENDIENTE };
  await env.OAUTH_KV.put('pend:' + id, JSON.stringify(reg), { expirationTtl: T_PENDIENTE + 60 });
  return {
    id,
    cambio: { campo: p.campo, antes: p.antes, despues: p.despues },
    referencia: p.referencia || null,
    aviso: p.aviso || null,
    instruccion: 'Para guardar este cambio, llame a confirmar_cambio con este id. Caduca en 10 minutos.'
  };
}

// ---------- ejecución ----------
export async function ejecutar(nombre, args, env, acceso) {
  args = args || {};
  const token = acceso.token;
  if (NOMBRES_BLOG.has(nombre)) return ejecutarBlog(nombre, args, env, acceso);
  if (NOMBRES_FOTOS.has(nombre)) return ejecutarFotos(nombre, args, env, acceso);
  if (NOMBRES_CATALOGO.has(nombre)) return ejecutarCatalogo(nombre, args, env, acceso);

  switch (nombre) {
    // ----- fase 1 -----
    case 'buscar_propiedades': {
      const q = ['select=' + COLUMNAS, 'order=updated_at.desc', 'limit=' + Math.min(Math.max(args.limite || 20, 1), 50)];
      if (args.municipio) q.push('municipio=ilike.' + enc('*' + args.municipio + '*'));
      if (args.zona) q.push('zona=ilike.' + enc('*' + args.zona + '*'));
      if (args.tipo) q.push('tipo=eq.' + enc(args.tipo));
      if (args.operacion) q.push('operacion=eq.' + enc(args.operacion));
      if (args.moneda) q.push('moneda=eq.' + enc(args.moneda));
      if (args.precio_min != null) q.push('precio=gte.' + Number(args.precio_min));
      if (args.precio_max != null) q.push('precio=lte.' + Number(args.precio_max));
      if (args.habitaciones_min != null) q.push('habitaciones=gte.' + Number(args.habitaciones_min));
      if (args.estado) q.push('estado=eq.' + enc(args.estado));
      const filas = await rest(env, token, 'propiedades?' + q.join('&'));
      return { total: filas.length, propiedades: filas.map(resumen) };
    }
    case 'ver_propiedad': {
      const ref = exigirRef(args.referencia);
      const filas = await rest(env, token, 'propiedades?select=' + COLUMNAS + ',fotos(principal)&referencia=eq.' + enc(ref) + '&limit=1');
      if (!filas[0]) return { encontrada: false };
      return { encontrada: true, propiedad: { ...resumen(filas[0]), descripcion: filas[0].descripcion, fotos: (filas[0].fotos || []).length } };
    }
    case 'enlace_whatsapp': {
      const ref = exigirRef(args.referencia);
      const filas = await rest(env, token, 'propiedades?select=referencia,titulo,whatsapp_override,representante:representantes(nombre,whatsapp)&referencia=eq.' + enc(ref) + '&limit=1');
      const p = filas[0];
      if (!p) return { encontrada: false };
      const numero = soloNumero(p.whatsapp_override || (p.representante && p.representante.whatsapp));
      const texto = 'Hola, me interesa la propiedad ' + p.referencia + (p.titulo ? ' (' + p.titulo + ')' : '') + '.';
      return {
        encontrada: true,
        representante: p.representante ? p.representante.nombre : null,
        enlace_whatsapp: numero ? 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texto) : null,
        nota: numero ? null : 'La propiedad no tiene número de WhatsApp asignado.'
      };
    }
    case 'revisar_catalogo': {
      const filas = await rest(env, token, 'propiedades?select=referencia,titulo,tipo,precio,estado,habitaciones,descripcion,fotos(principal)&limit=1000');
      const problemas = [];
      for (const p of filas) {
        const desc = (p.descripcion || '').trim();
        if (!desc) problemas.push({ referencia: p.referencia, problema: 'Descripción vacía' });
        else if (desc.length < 40) problemas.push({ referencia: p.referencia, problema: 'Descripción muy corta' });
        if (p.precio == null || Number(p.precio) <= 0) problemas.push({ referencia: p.referencia, problema: 'Precio vacío o cero' });
        if ((p.estado === 'publicado' || p.estado === 'reservado') && !(p.fotos || []).length) problemas.push({ referencia: p.referencia, problema: 'Publicada sin fotos' });
        if (p.tipo === 'terreno' && Number(p.habitaciones) > 0) problemas.push({ referencia: p.referencia, problema: 'Terreno con habitaciones: datos contradictorios' });
      }
      return { revisadas: filas.length, problemas };
    }

    // ----- fase 2: propuestas (no escriben nada) -----
    case 'crear_borrador': {
      const fila = {
        titulo: String(args.titulo).trim(), tipo: args.tipo, operacion: args.operacion,
        municipio: String(args.municipio).trim(), precio: Number(args.precio), moneda: args.moneda,
        estado: 'borrador'
      };
      for (const k of ['zona', 'habitaciones', 'banos', 'superficie_construida', 'descripcion']) {
        if (args[k] !== undefined && args[k] !== '') fila[k] = typeof args[k] === 'string' ? args[k].trim() : args[k];
      }
      return guardarPropuesta(env, acceso, {
        herramienta: 'crear_borrador', referencia: null, campo: 'nueva_propiedad',
        antes: null, despues: fila, aviso: 'Se creará con estado borrador: no aparece en el catálogo público.'
      });
    }
    case 'actualizar_descripcion': {
      const ref = exigirRef(args.referencia);
      const actual = await leerPropiedad(env, token, ref);
      if (!actual) throw new Error('No existe una propiedad con esa referencia.');
      const nueva = String(args.descripcion || '').trim();
      if (!nueva) throw new Error('La descripción no puede estar vacía.');
      return guardarPropuesta(env, acceso, {
        herramienta: 'actualizar_descripcion', referencia: ref, campo: 'descripcion',
        antes: actual.descripcion ?? null, despues: nueva, valorNuevo: nueva
      });
    }
    case 'cambiar_precio': {
      const ref = exigirRef(args.referencia);
      const actual = await leerPropiedad(env, token, ref);
      if (!actual) throw new Error('No existe una propiedad con esa referencia.');
      const nuevo = Number(args.precio);
      if (!(nuevo > 0)) throw new Error('El precio debe ser mayor que cero.');
      return guardarPropuesta(env, acceso, {
        herramienta: 'cambiar_precio', referencia: ref, campo: 'precio',
        antes: { precio: actual.precio, moneda: actual.moneda }, despues: { precio: nuevo, moneda: actual.moneda },
        valorNuevo: nuevo, aviso: 'La moneda no cambia.'
      });
    }
    case 'cambiar_estado': {
      const ref = exigirRef(args.referencia);
      const actual = await leerPropiedad(env, token, ref);
      if (!actual) throw new Error('No existe una propiedad con esa referencia.');
      const nuevo = args.estado;
      if (!ESTADOS_VALIDOS.includes(nuevo)) throw new Error('Estado no válido.');
      const aviso = nuevo === 'publicado' ? 'Al confirmar, la ficha pasará a ser visible al público.'
        : (nuevo === 'retirado' ? 'Al confirmar, la ficha dejará de mostrarse al público.' : null);
      return guardarPropuesta(env, acceso, {
        herramienta: 'cambiar_estado', referencia: ref, campo: 'estado',
        antes: actual.estado, despues: nuevo, valorNuevo: nuevo, aviso
      });
    }

    // ----- fase 2: confirmación -----
    case 'confirmar_cambio': {
      const id = String(args.id || '');
      if (!/^[A-Za-z0-9_-]{20,64}$/.test(id)) throw new Error('Id no válido.');
      const clave = 'pend:' + id;
      const p = await env.OAUTH_KV.get(clave, 'json');
      await env.OAUTH_KV.delete(clave); // un solo uso
      if (!p || p.exp < Math.floor(Date.now() / 1000)) throw new Error('La propuesta no existe o caducó. Vuelva a proponer el cambio.');
      if (p.userId !== acceso.userId) throw new Error('Esta propuesta pertenece a otra sesión.');

      if (p.tabla === 'articulos') return confirmarArticulo(p, env, acceso);
      if (p.tabla === 'fotos') return confirmarFotos(p, env, acceso);
      if (p.tabla === 'solicitudes') return confirmarSolicitudes(p, env, acceso);

      if (p.herramienta === 'crear_borrador') {
        const creada = await rest(env, token, 'propiedades?select=referencia,estado', { metodo: 'POST', cuerpo: p.despues });
        const fila = creada[0];
        const audit = await registrarAuditoria(env, token, { herramienta: 'crear_borrador', referencia: fila.referencia, campo: 'nueva_propiedad', antes: null, despues: p.despues });
        return { guardado: true, referencia: fila.referencia, estado: fila.estado, registrado: audit };
      }

      const ref = p.referencia;
      const actual = await leerPropiedad(env, token, ref, 'id,precio,moneda,estado,descripcion');
      if (!actual) throw new Error('La propiedad ya no existe.');
      const valorActual = p.campo === 'precio' ? { precio: actual.precio, moneda: actual.moneda } : actual[p.campo];
      if (JSON.stringify(valorActual ?? null) !== JSON.stringify(p.antes ?? null)) {
        throw new Error('El valor cambió desde la propuesta. Vuelva a proponer el cambio.');
      }
      const cuerpo = p.campo === 'precio' ? { precio: p.valorNuevo } : { [p.campo]: p.valorNuevo };
      await rest(env, token, 'propiedades?referencia=eq.' + enc(ref), { metodo: 'PATCH', cuerpo });
      const audit = await registrarAuditoria(env, token, { herramienta: p.herramienta, referencia: ref, campo: p.campo, antes: p.antes, despues: p.despues });
      return { guardado: true, referencia: ref, campo: p.campo, antes: p.antes, despues: p.despues, registrado: audit };
    }

    default:
      throw new Error('Herramienta desconocida.');
  }
}
