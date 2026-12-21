# Proveedor de IA (espacio preparado)

Aquí va la conexión con un modelo de IA (por ahora previsto: Gemini) para análisis de propiedades y zonas.

Reglas:
- La clave **nunca** se pone en el código, en el navegador ni en GitHub.
- Se guarda como secreto del Worker de Cloudflare (`GEMINI_API_KEY`) y se lee solo en el servidor.
- Las llamadas se hacen desde el Worker, nunca desde páginas públicas.
- Nada de esto está activo todavía: el archivo `proveedor.mjs` solo prepara la estructura y devuelve un error claro si falta la clave.
