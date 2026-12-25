// Herramientas de solo lectura (fase 1) del servidor MCP de CasasCuba.
// Reglas: no se exponen ubicacion_exacta, clientes, conversaciones ni mensajes; no se convierten monedas;
// no se inventan datos (las herramientas solo muestran lo que hay en la base de datos).
import { cabeceras } from '../data.mjs';

const COLUMNAS = 'referencia,titulo,tipo,operacion,precio,moneda,municipio,zona,habitaciones,banos,superficie_construida,estado,negociable,descripcion,updated_at';
const TIPOS_VALIDOS = ['casa','casa_semi','biplanta','apartamento','penthouse','duplex','villa','mansion','edificio','terreno','local','oficina','hostal','finca','otro'];
const ESTADOS_VALIDOS = ['borrador','pendiente','publicado','reservado','vendido','alquilado','retirado'];
const MONEDAS_VALIDAS = ['USD','EUR','MLC','CUP'];
const REF_RE = /^[A-Za-z0-9-]{3,20}$/;

export const DEFINICIONES = [
  {
    name: 'buscar_propiedades',
    description: 'Busca propiedades del catálogo. Todos los filtros son opcionales. Devuelve datos públicos (sin ubicación exacta).',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      municipio: { type: 'string', maxLength: 80 },
      zona: { type: 'string', maxLength: 80 },
      tipo: { type: 'string', enum: TIPOS_VALIDOS },
      operacion: { type: 'string', enum: ['venta','alquiler'] },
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
  }
];

function enc(v) { return encodeURIComponent(String(v)); }

async function rest(env, token, ruta) {
  const base = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
  const res = await fetch(base + '/rest/v1/' + ruta, { headers: { ...cabeceras(env.SUPABASE_ANON_KEY), Authorization: 'Bearer ' + token } });
  if (!res.ok) throw new Error('Consulta no disponible (' + res.status + ')');
  return res.json();
}

function soloNumero(n) { return String(n || '').replace(/\D/g, ''); }

function resumen(p) {
  return {
    referencia: p.referencia, titulo: p.titulo, tipo: p.tipo, operacion: p.operacion,
    precio: p.precio, moneda: p.moneda, municipio: p.municipio, zona: p.zona,
    habitaciones: p.habitaciones, banos: p.banos, superficie_construida: p.superficie_construida,
    estado: p.estado, negociable: p.negociable
  };
}

export async function ejecutar(nombre, args, env, token) {
  args = args || {};
  switch (nombre) {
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
      const ref = String(args.referencia || '');
      if (!REF_RE.test(ref)) throw new Error('Referencia no válida.');
      const filas = await rest(env, token, 'propiedades?select=' + COLUMNAS + ',fotos(principal)&referencia=eq.' + enc(ref) + '&limit=1');
      if (!filas[0]) return { encontrada: false };
      return { encontrada: true, propiedad: { ...resumen(filas[0]), descripcion: filas[0].descripcion, fotos: (filas[0].fotos || []).length } };
    }
    case 'enlace_whatsapp': {
      const ref = String(args.referencia || '');
      if (!REF_RE.test(ref)) throw new Error('Referencia no válida.');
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
    default:
      throw new Error('Herramienta desconocida.');
  }
}
