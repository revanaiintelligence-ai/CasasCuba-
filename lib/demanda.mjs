// Señales de demanda anónimas para Cuba Tools RE-IA (tabla demanda_senales).
// Se extraen con reglas, sin IA. No guarda el texto, ni el cliente, ni datos personales.

function normalizar(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// [patrón, zona, municipio]. Las zonas compuestas van antes que las simples.
const ZONAS = [
  ['nuevo vedado', 'Nuevo Vedado', 'Plaza'], ['vedado', 'Vedado', 'Plaza'],
  ['miramar', 'Miramar', 'Playa'], ['siboney', 'Siboney', 'Playa'], ['atabey', 'Atabey', 'Playa'],
  ['kohly', 'Kohly', 'Playa'], ['nautico', 'Náutico', 'Playa'], ['querejeta', 'Querejeta', 'Playa'],
  ['(?:reparto|en) flores', 'Flores', 'Playa'], ['santa fe', 'Santa Fe', 'Playa'],
  ['marina hemingway', 'Marina Hemingway', 'Playa'], ['altura de almendares', 'Altura de Almendares', 'Playa'],
  ['guiteras', 'Guiteras', 'La Habana del Este'], ['alamar', 'Alamar', 'La Habana del Este'],
  ['cojimar', 'Cojímar', 'La Habana del Este'], ['guanabo', 'Guanabo', 'La Habana del Este'],
  ['tarara', 'Tarará', 'La Habana del Este'], ['boca ciega', 'Boca Ciega', 'La Habana del Este'],
  ['santa maria del mar', 'Santa María del Mar', 'La Habana del Este'],
  ['playa baracoa', 'Playa Baracoa', 'Bauta']
];
// "playa" y "regla" también son palabras comunes: solo cuentan como municipio en formas claras.
const MUNICIPIOS = [
  ['centro habana', 'Centro Habana'], ['habana vieja', 'La Habana Vieja'], ['habana del este', 'La Habana del Este'],
  ['guanabacoa', 'Guanabacoa'], ['san miguel', 'San Miguel'], ['diez de octubre|10 de octubre', 'Diez de Octubre'],
  ['cerro', 'Cerro'], ['marianao', 'Marianao'], ['la lisa', 'La Lisa'], ['boyeros', 'Boyeros'],
  ['arroyo naranjo', 'Arroyo Naranjo'], ['cotorro', 'Cotorro'], ['municipio regla', 'Regla'],
  ['municipio playa|(?<!la )en playa(?! baracoa)', 'Playa']
];
const TIPOS = [
  ['penthouse', 'penthouse'], ['apartamentos?|apto', 'apartamento'], ['casas?', 'casa'],
  ['terrenos?|solar', 'terreno'], ['local(?:es)? comercial(?:es)?', 'local'], ['fincas?', 'finca']
];
const TEMAS = [
  ['documentos', 'documento|papeles|propiedad en regla|notari|escritura|registro de la propiedad'],
  ['forma de pago', 'forma de pago|transferencia|efectivo|a plazos|financia'],
  ['visitas', 'visitar|una visita|verla|ver la casa'],
  ['vender', 'vender|vendo'],
  ['alquiler', 'alquil|rentar|renta'],
  ['extranjeros', 'extranjer|desde fuera|otro pais'],
  ['precios', 'precio|cuanto (?:cuesta|vale)|valor']
];
const NUMEROS = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
const MONEDAS = [['usd|dolar(?:es)?', 'USD'], ['eur|euros?', 'EUR'], ['mlc', 'MLC'], ['cup|pesos cubanos', 'CUP']];

const palabra = (patron) => new RegExp('\\b(?:' + patron + ')\\b');

function importe(cifra, sufijo) {
  // "150,000" y "150.000" son miles; "1,5 mil" es decimal.
  const limpio = /^\d{1,3}([.,]\d{3})+$/.test(cifra) ? cifra.replace(/[.,]/g, '') : cifra.replace(',', '.');
  const n = Number(limpio) * (sufijo === 'mil' || sufijo === 'k' ? 1000 : sufijo ? 1000000 : 1);
  return Number.isFinite(n) ? n : null;
}

function presupuesto(t) {
  const num = '(\\d+(?:[.,]\\d+)*)\\s*(mil\\b|k\\b|millon(?:es)?\\b)?';
  const rango = t.match(new RegExp('entre\\s+' + num + '\\s*(?:y|a)\\s+' + num));
  if (rango) {
    const sufijo = rango[2] || rango[4];
    const a = importe(rango[1], sufijo), b = importe(rango[3], rango[4] || sufijo);
    if (a >= 1000 && b >= a) return { presupuesto_min: a, presupuesto_max: b };
  }
  const re = new RegExp('(hasta|presupuesto(?: de)?|tengo|menos de|maximo(?: de)?|desde|mas de)?\\s*\\$?\\s*' + num +
    '\\s*(usd\\b|dolar|euro|eur\\b|mlc\\b|cup\\b|pesos|m2\\b|metros)?', 'g');
  for (const m of t.matchAll(re)) {
    const [, pista, cifra, sufijo, unidad] = m;
    if (unidad === 'm2' || unidad === 'metros') continue;
    if (!pista && !sufijo && !unidad) continue;
    const n = importe(cifra, sufijo);
    if (n === null || n < 1000) continue;
    return pista === 'desde' || pista === 'mas de' ? { presupuesto_min: n } : { presupuesto_max: n };
  }
  return {};
}

// Devuelve la fila a guardar, o null si el mensaje no aporta ninguna señal.
export function extraerSenal(mensaje) {
  let t = normalizar(mensaje);
  const s = {};
  for (const [patron, zona, municipio] of ZONAS) {
    if (palabra(patron).test(t)) { s.zona = zona; s.municipio = municipio; break; }
  }
  if (!s.municipio) {
    const m = MUNICIPIOS.find(([patron]) => palabra(patron).test(t));
    if (m) s.municipio = m[1];
  }
  if (s.municipio) s.provincia = s.municipio === 'Bauta' ? 'Artemisa' : 'La Habana';
  const tipo = TIPOS.find(([patron]) => palabra(patron).test(t));
  if (tipo) s.tipo_inmueble = tipo[1];
  const hab = t.match(/\b(\d{1,2}|un|una|uno|dos|tres|cuatro|cinco|seis)\s+(?:cuartos?|habitacion(?:es)?|hab|dormitorios?)\b/);
  if (hab) s.habitaciones = NUMEROS[hab[1]] || Number(hab[1]);
  Object.assign(s, presupuesto(t));
  if (s.presupuesto_min || s.presupuesto_max) {
    const m = MONEDAS.find(([patron]) => palabra(patron).test(t));
    if (m) s.moneda = m[1];
  }
  const busca = Object.keys(s).length > 0;
  const tema = TEMAS.find(([, patron]) => new RegExp('\\b(?:' + patron + ')').test(t));
  if (tema) s.tema = tema[0];
  if (!busca && !tema) return null;
  return { tipo_senal: busca ? 'busqueda' : 'pregunta', ...s, registrado_por: 'gemini' };
}
