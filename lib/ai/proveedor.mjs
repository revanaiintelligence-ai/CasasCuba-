// Esqueleto del proveedor de IA. No hace llamadas todavía.
// La clave llega por el entorno del servidor (secreto de Cloudflare), nunca desde el código.
export function proveedorIA(env = {}) {
  const clave = env.GEMINI_API_KEY || '';
  return {
    disponible: Boolean(clave),
    async generar() {
      if (!clave) throw new Error('Falta el secreto GEMINI_API_KEY en el Worker.');
      throw new Error('La integración con IA todavía no está activada.');
    }
  };
}
