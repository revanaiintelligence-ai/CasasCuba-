# CHANGELOG – CasasCuba

Formato: fecha · cambio · archivos · resultado de pruebas (solo lo ejecutado).

## 2026-12-17 · Continuidad
- Creados `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `MODULES.md`, `NEXT_STEPS.md`, `CHANGELOG.md`.
- Copiada la especificación original a `docs/ESPECIFICACION-ORIGINAL.txt`.
- Pruebas: no se ejecutaron (cambio solo documental).
- Pendiente: subir a GitHub y guardar respaldo en Supabase (requiere autorización y credenciales del usuario).

## 2026-12-17 · Ejecución completa de pruebas (sin cambios de código)
- `tests/run-all.sh` → 5 superadas, 2 fallan (`tests/RESULTADOS.txt`):
  - Panel e2e: clic en PUBLICAR interceptado por `#sec-fotos`.
  - SQL seguridad: `column reference "n" is ambiguous` (línea 152 de `tests/seguridad.sql`).

## 2026-12-16 · Fase 2 – logotipo
- Logotipo oficial instalado: `public/img/logo-original.jpg`, `logo.png`, `icono-192.png`, `og-inicio.jpg`.
- Cabecera, ficha, login y pestañas actualizados.
- Pruebas: `npm test` 30/30.

## 2026-12-16 · Fase 2 – esquema SQL (parcial)
- `supabase/schema.sql`: tabla `solicitudes`, vistas `conteo_publico`, `mercado_provincia`, `mercado_municipio`.
- `tests/seguridad.sql`: bloque de fase 2 añadido (contiene el error de variable).
- Pruebas: `schema.sql` aplica sin error en dos ejecuciones; seguridad falla.

## 2026-12-16 · Auditoría y correcciones de fase 1
- Duplicar no copia verificación ni enlaces de fotos.
- Avisos de campos públicos; fechas de creación y actualización.
- CSV protegido contra fórmulas; WhatsApp normalizado a dígitos.
- Sección «Recién publicadas».
- CSP en `/admin/*`.
- Pruebas: mutaciones verificadas (las pruebas detectan la regresión); `tests/RESULTADOS.txt` anterior: 7 superadas.

## Fase 1 (anterior)
- Aplicación completa: catálogo, fichas, panel, galería, WhatsApp, SEO, RLS, documentación.

## 2026-12-18 · Conexión con GitHub y Supabase, Netlify y pruebas
- Repositorio `revanaiintelligence-ai/CasasCuba`: proyecto subido a `main` (commit 0ca001a), sin borrar el historial anterior.
- Supabase «CasasCuba's Project» (vbteampqboecmibwcuvo): esquema aplicado; 7 tablas con RLS. Pendiente: añadir el usuario administrador en `admins`.
- Netlify (`casacuba911`): último despliegue listo en el commit 0ca001a. No verificado en vivo desde la sesión (bloqueo de red). Pendiente comprobar variables de entorno.
- Panel: bloque «Conexiones» con botones «Conectar GitHub», «Conectar Supabase» (enlaces a conectores de Claude) y «Comprobar Supabase» (consulta real).
- `tests/seguridad.sql`: corregida la variable ambigua `n`. Prueba SQL superada.
- `tests/e2e/admin.cjs`: los clics sobre la barra fija se hacen tras comprobar que el botón es el elemento superior en ese punto. La comprobación de accionabilidad de Playwright daba falsos solapamientos. Pendiente: la prueba del panel aún falla de forma intermitente en la validación de moneda.
- Resultado de `tests/run-all.sh`: 6 superadas, 1 falla (panel de administración).

## 2026-12-18 · Panel de administración: pruebas en verde
- `public/js/admin.js`: eliminados los atributos `onerror` en línea del logo de la pantalla de acceso y de la barra superior (la CSP del panel los bloqueaba). Ahora el fallback se añade desde JavaScript (`data-quitar-si-error`).
- `tests/e2e/admin.cjs`: los botones de la barra fija (Guardar, Publicar) se activan con foco y Enter. La prueba con coordenadas fallaba porque la página seguía desplazándose durante el clic (desplazamiento suave); el clic con ratón sobre el botón se comprobó aparte.
- Esperas explícitas para el mensaje de validación de moneda.
- Resultado: `tests/run-all.sh` → 7 superadas, 0 fallan. Panel e2e ejecutado 5 veces seguidas, 5 superadas.
- Pendiente: comprobar en vivo (Netlify/Supabase reales) y añadir el usuario administrador en `admins`.
