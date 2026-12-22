// Lógica de clientes: validación del registro, palabra clave segura y bloqueo por intentos.
// Sin dependencias: usa WebCrypto (disponible en Cloudflare Workers y en Node 18+).

const enc = new TextEncoder();
const TIPOS = ['comprador', 'inversionista', 'propietario', 'otro'];
const ITER = 100000;
const MAX_INTENTOS = 5;
const BLOQUEO_MS = 15 * 60 * 1000;

export function normalizarTelefono(t) {
  const s = String(t || '').replace(/[\s().-]/g, '');
  return /^\+[1-9][0-9]{6,14}$/.test(s) ? s : null;
}

// Palabra clave: 6 a 30 letras o números, sin espacios. Se compara sin mayúsculas.
export function normalizarPalabraClave(p) {
  const s = String(p || '').trim().toLowerCase();
  return /^[\p{L}\p{N}]{6,30}$/u.test(s) ? s : null;
}

export function validarRegistro(d) {
  const errores = {};
  const nombre = String(d.nombre || '').trim();
  if (!nombre || nombre.length > 60 || /\s/.test(nombre)) errores.nombre = 'Escribe solo tu nombre, sin apellidos (máximo 60 caracteres).';
  const telefono = normalizarTelefono(d.telefono);
  if (!telefono) errores.telefono = 'Escribe el teléfono con prefijo internacional, por ejemplo +5355555555.';
  const tipo = String(d.tipo || '');
  if (!TIPOS.includes(tipo)) errores.tipo = 'Elige un tipo de cliente.';
  const tipoOtro = String(d.tipo_otro || '').trim();
  if (tipo === 'otro' && !tipoOtro) errores.tipo_otro = 'Describe el tipo de cliente.';
  const clave = normalizarPalabraClave(d.palabra_clave);
  if (!clave) errores.palabra_clave = 'La palabra clave debe tener entre 6 y 30 letras o números, sin espacios.';
  if (d.consentimiento !== true) errores.consentimiento = 'Debes aceptar el tratamiento de tus datos.';
  return Object.keys(errores).length
    ? { ok: false, errores }
    : { ok: true, valor: { nombre, telefono, tipo, tipo_otro: tipo === 'otro' ? tipoOtro : null, palabra_clave: clave } };
}

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function nuevaSal() {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}

// Hash con sal (PBKDF2-SHA256). Se guarda el hash y la sal, nunca la palabra clave.
export async function hashPalabraClave(clave, saltHex) {
  const material = await crypto.subtle.importKey('raw', enc.encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(saltHex), iterations: ITER },
    material, 256
  );
  return hex(bits);
}

// Índice único para impedir palabras claves repetidas sin guardar la palabra clave en claro.
// Requiere un secreto del servidor (CLIENTES_HMAC_SECRET).
export async function indiceUnico(clave, secreto) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(clave)));
}

export async function verificarPalabraClave(clave, saltHex, hashGuardado) {
  const calculado = await hashPalabraClave(clave, saltHex);
  // Comparación en tiempo constante.
  if (calculado.length !== hashGuardado.length) return false;
  let diff = 0;
  for (let i = 0; i < calculado.length; i++) diff |= calculado.charCodeAt(i) ^ hashGuardado.charCodeAt(i);
  return diff === 0;
}

// Bloqueo tras intentos fallidos. Devuelve el nuevo estado del registro.
export function trasIntentoFallido(estado, ahora = Date.now()) {
  const intentos = (estado.intentos_fallidos || 0) + 1;
  if (intentos >= MAX_INTENTOS) {
    return { intentos_fallidos: 0, bloqueado_hasta: new Date(ahora + BLOQUEO_MS).toISOString() };
  }
  return { intentos_fallidos: intentos, bloqueado_hasta: null };
}

export function estaBloqueado(estado, ahora = Date.now()) {
  return Boolean(estado.bloqueado_hasta) && new Date(estado.bloqueado_hasta).getTime() > ahora;
}
