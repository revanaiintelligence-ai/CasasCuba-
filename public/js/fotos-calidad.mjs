// Calidad de fotos: brillo, nitidez y huella visual (hash medio 8x8). Se calcula en el navegador del panel.
// Las funciones puras se prueban en tests; analizarUrl() necesita el navegador (canvas).

// gris: Uint8Array de w*h píxeles en escala de grises (0-255).
export function metricas(gris, w, h) {
  let suma = 0;
  for (let i = 0; i < gris.length; i++) suma += gris[i];
  const brillo = gris.length ? suma / gris.length : 0;
  // Varianza del Laplaciano (3x3): más alto = más detalle = más nítida.
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * gris[i] - gris[i - 1] - gris[i + 1] - gris[i - w] - gris[i + w];
      s += lap; s2 += lap * lap; n++;
    }
  }
  const media = n ? s / n : 0;
  const nitidez = n ? s2 / n - media * media : 0;
  return { brillo: Math.round(brillo * 10) / 10, nitidez: Math.round(nitidez) };
}

// Hash medio: 64 bits (8x8) comparados con la media. Devuelve hex de 16 caracteres.
export function hashMedio(gris8x8) {
  let suma = 0;
  for (let i = 0; i < 64; i++) suma += gris8x8[i];
  const media = suma / 64;
  let hex = '';
  for (let b = 0; b < 64; b += 4) {
    let nibble = 0;
    for (let k = 0; k < 4; k++) nibble = (nibble << 1) | (gris8x8[b + k] > media ? 1 : 0);
    hex += nibble.toString(16);
  }
  return hex;
}

export function distanciaHash(a, b) {
  if (!a || !b || a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}

// Carga la imagen (miniatura pública) y calcula sus métricas en el navegador.
export async function analizarUrl(url) {
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.crossOrigin = 'anonymous';
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('No se pudo leer la imagen.'));
    i.src = url;
  });
  const grises = (ancho) => {
    const esc = Math.min(1, ancho / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = Math.max(8, Math.round(img.naturalWidth * esc));
    c.height = Math.max(8, Math.round(img.naturalHeight * esc));
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const out = new Uint8Array(c.width * c.height);
    for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = (d[p] * 299 + d[p + 1] * 587 + d[p + 2] * 114) / 1000;
    return { out, w: c.width, h: c.height };
  };
  const m = grises(320);
  const r = metricas(m.out, m.w, m.h);
  const c8 = document.createElement('canvas');
  c8.width = 8; c8.height = 8;
  const g8 = c8.getContext('2d');
  g8.drawImage(img, 0, 0, 8, 8);
  const d8 = g8.getImageData(0, 0, 8, 8).data;
  const gris8 = new Array(64);
  for (let i = 0; i < 64; i++) gris8[i] = (d8[i * 4] * 299 + d8[i * 4 + 1] * 587 + d8[i * 4 + 2] * 114) / 1000;
  return { brillo: r.brillo, nitidez: r.nitidez, hash: hashMedio(gris8), fecha: new Date().toISOString() };
}
