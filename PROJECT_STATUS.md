# PROJECT_STATUS – CasasCuba Catálogo Inmobiliario

Última actualización: 2026-12-17
Carpeta: `/home/claude/casascuba/` (no es repositorio git todavía)

## Resumen

- Fase 1 (aplicación base): construida y probada en entorno de pruebas.
- Fase 2 (ampliación inspirada en cubahabitat.com, con equivalentes propios): en curso.
- Pruebas: última ejecución completa 2026-12-17 08:58 → 5 superadas, 2 fallan, 0 omitidas (`tests/RESULTADOS.txt`).
- Supabase real, Netlify real, GitHub: **no conectados ni probados**.

## Fallos activos (prioridad)

1. `tests/e2e/admin.cjs`: el clic en `#b-publicar` queda interceptado por `<details id="sec-fotos">` (texto de ayuda `p.ayuda`). En una repetición aislada no ocurre; la causa exacta aún no está identificada. No debe resolverse ocultando la prueba.
2. `tests/seguridad.sql` línea ~152: `column reference "n" is ambiguous` (variable PL/pgSQL `n` choca con la columna `n` de una vista). Error de la prueba, no del esquema.

## Estado por bloque

| Bloque | Estado |
|---|---|
| Catálogo público, fichas, WhatsApp, SEO, RLS (fase 1) | Terminado; probado en entorno de pruebas |
| Logotipo oficial | Terminado; verificado con capturas |
| F2-A SQL solicitudes y vistas de mercado | En curso; el esquema se aplica y repite sin error; falla la prueba de seguridad |
| F2-B Páginas (guías, FAQ, precios, landings, layout) | Pendiente |
| F2-C Favoritos y formularios | Pendiente |
| F2-D Portada ampliada | Pendiente |
| F2-E Bandeja de solicitudes en el panel | Pendiente |
| F2-F Pruebas finales, documentación, ZIP | Pendiente |
| Repositorio GitHub `revanaiintelligence-ai/CasasCuba` | Pendiente; requiere autorización explícita |
| Respaldo en Supabase (bitácora/estado) | Pendiente; requiere URL y clave del proyecto del usuario |

## No verificado (no afirmar como funcionando)

Proyecto Supabase real, despliegue Netlify real, supabase-js real (en pruebas se usa un sustituto), teléfonos reales, vista previa real en WhatsApp/Facebook, indexación, antispam con CAPTCHA (no existe; solo campo trampa y límites en BD).

## Decisiones vigentes

- Sin conversión monetaria automática; precios originales intactos.
- Niveles de verificación solo los asigna el administrador.
- Estadísticas de precios: medianas de precios solicitados, solo con ≥3 anuncios con precio.
- Excluido por ahora: mapa, versión en inglés, calculadora de impuestos, citas legales.
- Guías: listas generales, sin cifras legales; revisión por notario/abogado antes de darlas por definitivas.
