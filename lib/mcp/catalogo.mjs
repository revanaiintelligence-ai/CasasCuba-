// Herramientas de catálogo, ventas y solicitudes del servidor MCP (fase C).
// comparar_propiedades, similares, mejorar_descripcion, texto_redes, ver_solicitudes,
// atender_solicitud, coincidencias, resumen_catalogo.
// Reglas: el teléfono de los clientes se muestra solo con los últimos 4 dígitos, salvo que la persona
// pida el número completo en ese mismo mensaje (contacto_completo). Nunca se exponen ubicacion_exacta
// ni direcciones. Los textos los redacta Claude con los datos que devuelve la herramienta; nada se guarda
// sin confirmación (actualizar_descripcion o atender_solicitud + confirmar_cambio).
import { base, enc, rest, guardarPropuesta, confirmarFilas } from './comun.mjs';

const REF_RE = /^CC-\d{4,8}$/;
const ID_RE = /^[0-9A-Za-z-]{1,64}$/;
const SITIO = 'https://casascuba.cubacasas911.workers.dev';
const TIPOS_SOL = ['publicar', 'comprar', 'valoracion', 'alerta', 'contacto'];
const ESTADOS_SOL = ['nueva', 'atendida', 'descartada'];
const CANALES_RED = ['facebook', 'instagram', 'whatsapp'];

const COMPARAR = 'referencia,titulo,tipo,operacion,estado,precio,moneda,negociable,municipio,zona,habitaciones,banos,superficie_construida,superficie_terreno,plantas,garaje,piscina,patio';
const FICHA = COMPARAR + ',descripcion,terraza,jardin,cisterna,balcon,azotea,cuarto_servicio,planta_electrica';
const PUBLICAS = ['publicado', 'reservado'];

export const DEFINICIONES_CATALOGO = [
  {
    name: 'comparar_propiedades',
    description: 'Compara de 2 a 3 propiedades lado a lado (precio, superficies, habitaciones, extras) y dice en qué campos difieren. No muestra ubicación exacta.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencias'], properties: {
      referencias: { type: 'array', minItems: 2, maxItems: 3, items: { type: 'string', maxLength: 20 } }
    } }
  },
  {
    name: 'similares',
    description: 'Busca propiedades publicadas parecidas a una: mismo tipo, operación y municipio, y precio cercano si tiene la misma moneda.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: {
      referencia: { type: 'string', maxLength: 20 },
      limite: { type: 'integer', minimum: 1, maximum: 10 }
    } }
  },
  {
    name: 'mejorar_descripcion',
    description: 'Devuelve los datos de una propiedad y la descripción actual para que Claude redacte una nueva. No guarda nada: para guardarla, mostrar el texto a la persona y, si lo confirma, usar actualizar_descripcion.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: {
      referencia: { type: 'string', maxLength: 20 }
    } }
  },
  {
    name: 'texto_redes',
    description: 'Devuelve los datos de una propiedad, su enlace público y el canal (facebook, instagram o whatsapp) para que Claude redacte la publicación. No publica nada.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia', 'canal'], properties: {
      referencia: { type: 'string', maxLength: 20 },
      canal: { type: 'string', enum: CANALES_RED }
    } }
  },
  {
    name: 'ver_solicitudes',
    description: 'Lista solicitudes de clientes (publicar, comprar, valoración, alerta, contacto). El teléfono o correo sale parcial. Ponga contacto_completo solo si la persona pidió el número completo en este mensaje.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {
      tipo: { type: 'string', enum: TIPOS_SOL },
      estado: { type: 'string', enum: ESTADOS_SOL },
      limite: { type: 'integer', minimum: 1, maximum: 50 },
      contacto_completo: { type: 'boolean' }
    } }
  },
  {
    name: 'atender_solicitud',
    description: 'Propone marcar una solicitud como atendida o descartada, y opcionalmente añadir una nota. Se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['id', 'estado'], properties: {
      id: { type: 'string', maxLength: 64 },
      estado: { type: 'string', enum: ['atendida', 'descartada'] },
      notas: { type: 'string', maxLength: 2000 }
    } }
  },
  {
    name: 'coincidencias',
    description: 'Para una solicitud de alerta (precio y zona) o de comprar (zona), busca propiedades publicadas que encajen. Para búsquedas en texto libre, la coincidencia por zona es orientativa.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['solicitud_id'], properties: {
      solicitud_id: { type: 'string', maxLength: 64 }
    } }
  },
  {
    name: 'resumen_catalogo',
    description: 'Resumen del catálogo: propiedades por estado, tipo, operación y municipio, y solicitudes nuevas por tipo. Sin datos personales.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} }
  }
];

export const NOMBRES_CATALOGO = new Set(DEFINICIONES_CATALOGO.map((d) => d.name));

// ---------- privacidad ----------
// Teléfono: últimos 4 dígitos. Correo: primera letra y dominio.
export function enmascarar(contacto, completo = false) {
  const c = String(contacto || '');
  if (completo) return c;
  if (c.includes('@')) { const [u, d] = c.split('@'); return (u[0] || '') + '***@' + d; }
  const dig = c.replace(/\D/g, '');
  return dig.length >= 4 ? '•••• ' + dig.slice(-4) : '••••';
}

// Quita números de teléfono que la persona escribió dentro del mensaje o comentario.
export function ocultarTelefonos(texto) {
  return String(texto || '').replace(/\+?\d[\d\s-]{6,}\d/g, '[número oculto]');
}

async function cargarPropiedades(env, token, refs, columnas) {
  const filas = await rest(env, token, 'propiedades?select=' + columnas + '&referencia=in.(' + refs.map(enc).join(',') + ')');
  return filas;
}

function soloNumero(n) { return String(n || '').replace(/\D/g, ''); }

function exigirRef(ref) {
  if (!REF_RE.test(String(ref || ''))) throw new Error('Referencia no válida (formato CC-0001).');
  return String(ref);
}

function exigirId(id) {
  const s = String(id || '');
  if (!ID_RE.test(s)) throw new Error('Id no válido.');
  return s;
}

async function cargarPropiedad(env, token, ref, columnas) {
  const filas = await rest(env, token, 'propiedades?select=' + columnas + '&referencia=eq.' + enc(ref) + '&limit=1');
  if (!filas[0]) throw new Error('No existe una propiedad con la referencia ' + ref + '.');
  return filas[0];
}

function sinNulos(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined));
}

function resumenSolicitud(s, completo) {
  const datos = { ...(s.datos || {}) };
  delete datos.fotos;
  for (const k of ['mensaje', 'comentario']) if (datos[k]) datos[k] = ocultarTelefonos(datos[k]);
  return {
    id: s.id, tipo: s.tipo, estado: s.estado, fecha: s.created_at, canal: s.canal,
    nombre: s.nombre || null, contacto: enmascarar(s.contacto, completo), datos
  };
}

// ---------- ejecución ----------
export async function ejecutarCatalogo(nombre, args, env, acceso) {
  args = args || {};
  const token = acceso.token;

  switch (nombre) {
    case 'comparar_propiedades': {
      const refs = [...new Set((args.referencias || []).map(exigirRef))];
      if (refs.length < 2 || refs.length > 3) throw new Error('Indique de 2 a 3 referencias distintas.');
      const filas = await cargarPropiedades(env, token, refs, COMPARAR);
      const faltan = refs.filter((r) => !filas.some((f) => f.referencia === r));
      if (faltan.length) throw new Error('No existe(n): ' + faltan.join(', ') + '.');
      const orden = refs.map((r) => filas.find((f) => f.referencia === r));
      const campos = COMPARAR.split(',').filter((c) => c !== 'referencia');
      const diferencias = campos.filter((c) => new Set(orden.map((p) => JSON.stringify(p[c] ?? null))).size > 1);
      return { propiedades: orden, campos_que_difieren: diferencias };
    }

    case 'similares': {
      const ref = exigirRef(args.referencia);
      const p = await cargarPropiedad(env, token, ref, 'id,referencia,tipo,operacion,municipio,precio,moneda');
      const q = ['select=' + COMPARAR, 'estado=in.(' + PUBLICAS.join(',') + ')', 'id=neq.' + enc(p.id),
        'tipo=eq.' + enc(p.tipo), 'operacion=eq.' + enc(p.operacion), 'limit=50'];
      if (p.municipio) q.push('municipio=eq.' + enc(p.municipio));
      let filas = await rest(env, token, 'propiedades?' + q.join('&'));
      if (p.precio != null && p.moneda) {
        const precio = Number(p.precio);
        filas = filas.filter((f) => f.moneda !== p.moneda || f.precio == null || (Number(f.precio) >= precio * 0.7 && Number(f.precio) <= precio * 1.3));
        const distancia = (f) => (f.moneda === p.moneda && f.precio != null ? Math.abs(Number(f.precio) - precio) / precio : 1);
        filas.sort((a, b) => distancia(a) - distancia(b));
      }
      const limite = Math.min(Math.max(args.limite || 5, 1), 10);
      return { referencia: p.referencia, total: Math.min(filas.length, limite), similares: filas.slice(0, limite) };
    }

    case 'mejorar_descripcion': {
      const ref = exigirRef(args.referencia);
      const p = await cargarPropiedad(env, token, ref, FICHA);
      const { descripcion, ...datos } = p;
      return {
        datos: sinNulos(datos),
        descripcion_actual: descripcion || null,
        instruccion: 'Redacte una descripción nueva usando solo estos datos (no invente metros, extras ni ubicación). Muéstrela a la persona. Si la confirma, llame a actualizar_descripcion con ese texto.'
      };
    }

    case 'texto_redes': {
      const ref = exigirRef(args.referencia);
      const canal = String(args.canal || '');
      if (!CANALES_RED.includes(canal)) throw new Error('Canal no válido.');
      const p = await cargarPropiedad(env, token, ref, FICHA + ',whatsapp_override,representante:representantes(nombre,whatsapp)');
      const { descripcion, whatsapp_override, representante, ...datos } = p;
      const enlaceFicha = SITIO + '/p/' + p.referencia;
      const salida = {
        canal,
        enlace_ficha: enlaceFicha,
        datos: sinNulos(datos),
        descripcion_actual: descripcion || null,
        instruccion: 'Redacte la publicación para este canal con solo estos datos. Incluya el enlace de la ficha. Muéstrela a la persona; no la publique usted.'
      };
      if (canal === 'whatsapp') {
        // Enlace de WhatsApp del representante con el texto ya escrito: se pone al final del mensaje con el icono 💬.
        const numero = soloNumero(whatsapp_override || (representante && representante.whatsapp));
        const texto = 'Hola, me interesa la propiedad ' + p.referencia + (p.titulo ? ' (' + p.titulo + ')' : '') + '. ' + enlaceFicha;
        salida.enlace_whatsapp_canal = numero ? 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texto) : null;
        salida.icono = '💬';
        salida.nota = numero ? null : 'La propiedad no tiene número de WhatsApp: el texto irá sin enlace de WhatsApp.';
        salida.instruccion += ' En WhatsApp, termine el mensaje con 💬 y el enlace de WhatsApp (enlace_whatsapp_canal) si existe.';
      }
      return salida;
    }

    case 'ver_solicitudes': {
      const q = ['select=id,tipo,estado,nombre,contacto,canal,datos,created_at', 'order=created_at.desc',
        'limit=' + Math.min(Math.max(args.limite || 20, 1), 50)];
      if (args.tipo) q.push('tipo=eq.' + enc(args.tipo));
      if (args.estado) q.push('estado=eq.' + enc(args.estado));
      const filas = await rest(env, token, 'solicitudes?' + q.join('&'));
      const completo = args.contacto_completo === true;
      return { total: filas.length, contacto_completo: completo, solicitudes: filas.map((s) => resumenSolicitud(s, completo)) };
    }

    case 'atender_solicitud': {
      const id = exigirId(args.id);
      const [s] = await rest(env, token, 'solicitudes?select=id,estado,notas&id=eq.' + enc(id) + '&limit=1');
      if (!s) throw new Error('No existe esa solicitud.');
      const filas = [];
      if (s.estado !== args.estado) filas.push({ id, campo: 'estado', antes: s.estado, valor: args.estado });
      const notas = args.notas !== undefined ? String(args.notas).trim() : undefined;
      if (notas !== undefined && notas !== (s.notas || '')) filas.push({ id, campo: 'notas', antes: s.notas ?? null, valor: notas || null });
      if (!filas.length) return { id, sin_cambios: true, nota: 'La solicitud ya tiene ese estado y esas notas.' };
      return guardarPropuesta(env, acceso, {
        herramienta: 'atender_solicitud', referencia: 'solicitud:' + id, tabla: 'solicitudes', campo: 'estado',
        antes: { estado: s.estado, notas: s.notas ?? null }, despues: { estado: args.estado, notas: notas ?? s.notas ?? null },
        filas, aviso: args.estado === 'descartada' ? 'La solicitud dejará de aparecer como pendiente.' : null
      });
    }

    case 'coincidencias': {
      const id = exigirId(args.solicitud_id);
      const [s] = await rest(env, token, 'solicitudes?select=id,tipo,datos&id=eq.' + enc(id) + '&limit=1');
      if (!s) throw new Error('No existe esa solicitud.');
      const d = s.datos || {};
      if (s.tipo !== 'alerta' && s.tipo !== 'comprar') {
        return { solicitud_id: id, nota: 'Este tipo de solicitud no tiene criterios de búsqueda.' };
      }
      const q = ['select=' + COMPARAR, 'estado=in.(' + PUBLICAS.join(',') + ')', 'order=updated_at.desc', 'limit=50'];
      if (d.zona) q.push('zona=ilike.' + enc('*' + String(d.zona).trim() + '*'));
      if (s.tipo === 'alerta') {
        if (d.moneda) q.push('moneda=eq.' + enc(d.moneda));
        const min = Number(d.precio_min), max = Number(d.precio_max);
        if (Number.isFinite(min) && min > 0) q.push('precio=gte.' + min);
        if (Number.isFinite(max) && max > 0) q.push('precio=lte.' + max);
      }
      const filas = await rest(env, token, 'propiedades?' + q.join('&'));
      return {
        solicitud_id: id, tipo: s.tipo, criterios: sinNulos({ zona: d.zona, precio_min: d.precio_min, precio_max: d.precio_max, moneda: d.moneda, busco: s.tipo === 'comprar' ? d.busco : undefined }),
        total: Math.min(filas.length, 10), coincidencias: filas.slice(0, 10),
        nota: s.tipo === 'comprar' ? 'La búsqueda en texto libre se filtra solo por zona: revise las fichas.' : null
      };
    }

    case 'resumen_catalogo': {
      const props = await rest(env, token, 'propiedades?select=estado,tipo,operacion,municipio&limit=1000');
      const sols = await rest(env, token, 'solicitudes?select=tipo&estado=eq.nueva&limit=1000');
      const contar = (lista, clave) => lista.reduce((m, f) => { const k = f[clave] || 'sin dato'; m[k] = (m[k] || 0) + 1; return m; }, {});
      const porMunicipio = Object.entries(contar(props, 'municipio')).sort((a, b) => b[1] - a[1]).slice(0, 10);
      return {
        propiedades: { total: props.length, por_estado: contar(props, 'estado'), por_tipo: contar(props, 'tipo'), por_operacion: contar(props, 'operacion'), top_municipios: Object.fromEntries(porMunicipio) },
        solicitudes_nuevas: { total: sols.length, por_tipo: contar(sols, 'tipo') }
      };
    }

    default:
      throw new Error('Herramienta desconocida.');
  }
}

export async function confirmarSolicitudes(p, env, acceso) {
  return confirmarFilas('solicitudes', p, env, acceso);
}
