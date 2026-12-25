// Herramientas de fotos del servidor MCP (fase B).
// ver_fotos, analizar_fotos, elegir_portada, ordenar_fotos, describir_foto.
// Reglas: no se suben ni se borran fotos (eso se hace en el panel); todo cambio se propone y se guarda
// solo con confirmar_cambio; el análisis usa los datos que guarda el panel (brillo, nitidez, huella).
import { metricas, distanciaHash } from '../../public/js/fotos-calidad.mjs';
import { urlImagen } from '../../public/js/blog-core.mjs';
import { base, enc, rest, registrarAuditoria, guardarPropuesta } from './comun.mjs';

export const UMBRAL_BRILLO_MIN = 55;   // por debajo: oscura
export const UMBRAL_NITIDEZ_MIN = 100; // por debajo: borrosa
export const UMBRAL_REPETIDA = 6;      // bits de diferencia como máximo: parecida a otra
const MAX_MINIATURA_BYTES = 500 * 1024;
const REF_RE = /^CC-\d{4,8}$/;
const ID_RE = /^[0-9A-Za-z-]{1,64}$/;

const REF = { type: 'string', maxLength: 20 };

export const DEFINICIONES_FOTOS = [
  {
    name: 'ver_fotos',
    description: 'Lista las fotos de una propiedad en orden, con su texto alternativo, sus enlaces públicos y el resultado del análisis de calidad (si el panel lo ha calculado).',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: { referencia: REF } }
  },
  {
    name: 'analizar_fotos',
    description: 'Revisa las fotos de una propiedad: oscuras, borrosas, parecidas entre sí y sin analizar. Los umbrales son orientativos.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: { referencia: REF } }
  },
  {
    name: 'elegir_portada',
    description: 'Propone como foto de portada la más nítida que pase la revisión (no oscura, borrosa ni repetida). Se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia'], properties: { referencia: REF } }
  },
  {
    name: 'ordenar_fotos',
    description: 'Propone un nuevo orden de las fotos de una propiedad. Hay que pasar todos los ids de sus fotos, en el orden deseado. Se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['referencia', 'ids'], properties: {
      referencia: REF,
      ids: { type: 'array', minItems: 1, maxItems: 60, items: { type: 'string', maxLength: 64 } }
    } }
  },
  {
    name: 'describir_foto',
    description: 'Sin alt: muestra la miniatura de una foto y su texto alternativo actual, para que pueda escribir uno. Con alt (5 a 250 caracteres): propone ese texto alternativo; se guarda con confirmar_cambio.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: {
      id: { type: 'string', maxLength: 64 },
      alt: { type: 'string', minLength: 5, maxLength: 250 }
    } }
  }
];

export const NOMBRES_FOTOS = new Set(DEFINICIONES_FOTOS.map((d) => d.name));

// ---------- lectura ----------
async function cargarPropiedad(env, token, ref) {
  if (!REF_RE.test(String(ref || ''))) throw new Error('Referencia no válida (formato CC-0001).');
  const filas = await rest(env, token, 'propiedades?select=id,referencia,titulo&referencia=eq.' + enc(ref) + '&limit=1');
  if (!filas[0]) throw new Error('No existe una propiedad con esa referencia.');
  return filas[0];
}

const COLUMNAS_FOTO = 'id,orden,principal,alt,path,thumb_path,analisis';

async function cargarFotos(env, token, propiedadId) {
  return rest(env, token, 'fotos?select=' + COLUMNAS_FOTO + '&propiedad_id=eq.' + enc(propiedadId) + '&order=orden.asc');
}

// Evalúa cada foto con los datos del panel. La primera de un grupo de parecidas queda; las siguientes se marcan.
export function evaluarFotos(fotos) {
  const anteriores = [];
  return fotos.map((f) => {
    const a = f.analisis;
    if (!a || typeof a.brillo !== 'number') {
      return { id: f.id, orden: f.orden, principal: !!f.principal, estado: 'sin_analizar', problemas: ['sin analizar: use 🔍 Revisar calidad de fotos en el panel'] };
    }
    const problemas = [];
    if (a.brillo < UMBRAL_BRILLO_MIN) problemas.push('oscura');
    if (a.nitidez < UMBRAL_NITIDEZ_MIN) problemas.push('borrosa');
    const parecida = a.hash ? anteriores.find((x) => distanciaHash(x.hash, a.hash) <= UMBRAL_REPETIDA) : null;
    if (parecida) problemas.push('parecida a la foto de orden ' + parecida.orden);
    if (a.hash) anteriores.push({ hash: a.hash, orden: f.orden });
    return {
      id: f.id, orden: f.orden, principal: !!f.principal,
      estado: problemas.length ? 'revisar' : 'ok', problemas, brillo: a.brillo, nitidez: a.nitidez
    };
  });
}

// ---------- confirmación ----------
export async function confirmarFotos(p, env, acceso) {
  const ids = [...new Set(p.filas.map((f) => f.id))];
  const actuales = await rest(env, acceso.token, 'fotos?select=id,principal,orden,alt&id=in.(' + ids.map(enc).join(',') + ')');
  if (actuales.length !== ids.length) throw new Error('Alguna foto ya no existe. Vuelva a proponer el cambio.');
  const mapa = new Map(actuales.map((f) => [f.id, f]));
  for (const f of p.filas) {
    const valor = mapa.get(f.id)[f.campo] ?? null;
    if (JSON.stringify(valor) !== JSON.stringify(f.antes ?? null)) {
      throw new Error('Las fotos cambiaron desde la propuesta. Vuelva a proponer el cambio.');
    }
  }
  // Primero se quita la portada anterior y después se pone la nueva (así nunca hay dos a la vez).
  const filas = [...p.filas].sort((a, b) => (a.valor === true ? 1 : 0) - (b.valor === true ? 1 : 0));
  for (const f of filas) {
    await rest(env, acceso.token, 'fotos?id=eq.' + enc(f.id), { metodo: 'PATCH', cuerpo: { [f.campo]: f.valor } });
  }
  const registrado = await registrarAuditoria(env, acceso.token, { herramienta: p.herramienta, referencia: p.referencia, campo: p.campo, antes: p.antes, despues: p.despues });
  return { guardado: true, referencia: p.referencia, campo: p.campo, fotos_cambiadas: filas.length, antes: p.antes, despues: p.despues, registrado };
}

// ---------- imagen para describir ----------
function aBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- ejecución ----------
export async function ejecutarFotos(nombre, args, env, acceso) {
  args = args || {};
  const token = acceso.token;

  switch (nombre) {
    case 'ver_fotos': {
      const p = await cargarPropiedad(env, token, args.referencia);
      const fotos = await cargarFotos(env, token, p.id);
      return {
        referencia: p.referencia, total: fotos.length,
        fotos: fotos.map((f) => ({
          id: f.id, orden: f.orden, principal: !!f.principal, alt: f.alt || null,
          miniatura: urlImagen(base(env), f.thumb_path || f.path),
          completa: urlImagen(base(env), f.path),
          analisis: f.analisis ? { brillo: f.analisis.brillo, nitidez: f.analisis.nitidez } : null
        }))
      };
    }

    case 'analizar_fotos': {
      const p = await cargarPropiedad(env, token, args.referencia);
      const resultados = evaluarFotos(await cargarFotos(env, token, p.id));
      const sinAnalizar = resultados.filter((r) => r.estado === 'sin_analizar').length;
      return {
        referencia: p.referencia, total: resultados.length,
        ok: resultados.filter((r) => r.estado === 'ok').length,
        revisar: resultados.filter((r) => r.estado === 'revisar'),
        sin_analizar: sinAnalizar,
        nota: sinAnalizar ? 'Hay fotos sin analizar: abra la ficha en el panel y use 🔍 Revisar calidad de fotos.' : null,
        umbrales: { brillo_minimo: UMBRAL_BRILLO_MIN, nitidez_minima: UMBRAL_NITIDEZ_MIN, parecida_si_diferencia_bits_max: UMBRAL_REPETIDA }
      };
    }

    case 'elegir_portada': {
      const p = await cargarPropiedad(env, token, args.referencia);
      const fotos = await cargarFotos(env, token, p.id);
      if (!fotos.length) throw new Error('La propiedad no tiene fotos.');
      const evaluadas = evaluarFotos(fotos);
      const candidatas = evaluadas.filter((r) => r.estado === 'ok');
      if (!candidatas.length) throw new Error('Ninguna foto pasa la revisión (oscura, borrosa o repetida). Revise las fotos en el panel.');
      const elegida = candidatas.reduce((mejor, r) => (r.nitidez > mejor.nitidez || (r.nitidez === mejor.nitidez && r.orden < mejor.orden) ? r : mejor));
      const actual = fotos.find((f) => f.principal) || null;
      if (actual && actual.id === elegida.id && fotos.filter((f) => f.principal).length === 1) {
        return { referencia: p.referencia, sin_cambios: true, nota: 'Esa foto ya es la portada.' };
      }
      const filas = fotos
        .filter((f) => !!f.principal !== (f.id === elegida.id))
        .map((f) => ({ id: f.id, campo: 'principal', antes: !!f.principal, valor: f.id === elegida.id }));
      return guardarPropuesta(env, acceso, {
        herramienta: 'elegir_portada', referencia: p.referencia, tabla: 'fotos', campo: 'portada',
        antes: actual ? actual.id : null, despues: elegida.id, filas,
        aviso: 'Se cambiará la foto de portada de la ficha.'
      });
    }

    case 'ordenar_fotos': {
      const p = await cargarPropiedad(env, token, args.referencia);
      const fotos = await cargarFotos(env, token, p.id);
      const pedidos = Array.isArray(args.ids) ? args.ids.map(String) : [];
      if (!pedidos.length || pedidos.some((id) => !ID_RE.test(id))) throw new Error('Lista de ids no válida.');
      if (new Set(pedidos).size !== pedidos.length) throw new Error('Hay ids repetidos.');
      const propias = new Set(fotos.map((f) => f.id));
      if (pedidos.length !== fotos.length || pedidos.some((id) => !propias.has(id))) {
        throw new Error('Debe incluir exactamente todas las fotos de la propiedad (' + fotos.length + ').');
      }
      const porId = new Map(fotos.map((f) => [f.id, f]));
      const filas = pedidos
        .map((id, i) => ({ id, campo: 'orden', antes: porId.get(id).orden, valor: i }))
        .filter((f) => f.antes !== f.valor);
      if (!filas.length) return { referencia: p.referencia, sin_cambios: true, nota: 'El orden ya es ese.' };
      return guardarPropuesta(env, acceso, {
        herramienta: 'ordenar_fotos', referencia: p.referencia, tabla: 'fotos', campo: 'orden',
        antes: fotos.map((f) => f.id), despues: pedidos, filas
      });
    }

    case 'describir_foto': {
      const id = String(args.id || '');
      if (!ID_RE.test(id)) throw new Error('Id de foto no válido.');
      const filas = await rest(env, token, 'fotos?select=id,propiedad_id,path,thumb_path,alt&id=eq.' + enc(id) + '&limit=1');
      const foto = filas[0];
      if (!foto) throw new Error('No existe esa foto.');
      const prop = (await rest(env, token, 'propiedades?select=referencia&id=eq.' + enc(foto.propiedad_id) + '&limit=1'))[0];
      const referencia = prop ? prop.referencia : null;

      if (args.alt === undefined) {
        const ruta = foto.thumb_path || foto.path;
        const res = await fetch(urlImagen(base(env), ruta));
        if (!res.ok) throw new Error('No se pudo leer la miniatura (' + res.status + ').');
        const buf = await res.arrayBuffer();
        const datos = { id: foto.id, referencia, alt_actual: foto.alt || null };
        if (buf.byteLength > MAX_MINIATURA_BYTES) {
          return { ...datos, aviso: 'La miniatura es demasiado grande para mostrarla aquí. Escriba el texto alternativo a partir de la descripción de la propiedad.' };
        }
        return {
          ...datos,
          instruccion: 'Escriba un texto alternativo breve (5 a 250 caracteres) que describa lo que se ve, y llame a describir_foto con este id y el campo alt.',
          __bloques: [{ type: 'image', data: aBase64(buf), mimeType: 'image/jpeg' }]
        };
      }

      const alt = String(args.alt).trim();
      if (alt.length < 5 || alt.length > 250) throw new Error('El texto alternativo debe tener entre 5 y 250 caracteres.');
      if (alt === (foto.alt || '')) return { id: foto.id, referencia, sin_cambios: true, nota: 'Ese texto ya está guardado.' };
      return guardarPropuesta(env, acceso, {
        herramienta: 'describir_foto', referencia, tabla: 'fotos', campo: 'alt',
        antes: foto.alt ?? null, despues: alt,
        filas: [{ id: foto.id, campo: 'alt', antes: foto.alt ?? null, valor: alt }]
      });
    }

    default:
      throw new Error('Herramienta desconocida.');
  }
}
