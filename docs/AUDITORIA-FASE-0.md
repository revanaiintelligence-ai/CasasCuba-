# Auditoría — Fase 0 (CasasCuba)

Fecha: 2026-12-20. Repositorio principal: **revanaiintelligence-ai/CasasCuba-** (contiene el catálogo actual).
Rama de trabajo: `fase-0-auditoria`. No se modifica `main`.

## 1. Repositorios

| Repositorio | Papel |
|---|---|
| `revanaiintelligence-ai/CasasCuba-` | **Principal.** Catálogo, Supabase y despliegue en Cloudflare Worker `casascuba`. |
| `revanaiintelligence-ai/CasasCuba` | No es el principal. Solo contiene la web de Wix y una redirección. No se usa como destino del proyecto. |

## 2. Estado del principal (`main`)

- 49 archivos en `main`: catálogo, panel `/admin/`, lógica de fichas, funciones, pruebas, documentación y esquema de Supabase.
- Cambios añadidos durante esta sesión: `wrangler.toml` y `src/worker.mjs` (Worker de Cloudflare), `.github/workflows/desplegar-cloudflare.yml` (despliegue automático con pruebas previas), PWA (`manifest.webmanifest`, `sw.js`, `js/pwa.js`, iconos nuevos).

## 3. Funcionalidades del catálogo (a conservar)

- Búsqueda, filtros y orden.
- Fichas individuales en `/p/:ref` y `/propiedad/:ref`, con galería, precios sin conversión y niveles de verificación (solo administrador).
- Contacto por WhatsApp de representantes.
- SEO de fichas con datos estructurados, `sitemap.xml` y `robots.txt`.
- Panel de administración con inicio de sesión en Supabase.
- PWA instalable en Android.

## 4. Base de datos (Supabase, RLS activo)

Tablas: `admins`, `representantes`, `propiedades`, `fotos`, `ubicaciones`, `config`, `solicitudes`. Vistas públicas: `ubicaciones_publicas`, `conteo_publico`, `mercado_provincia`, `mercado_municipio`.

Datos actuales: 2 representantes y 1 fila en `config`; sin propiedades publicadas todavía.

## 5. Pruebas

- `npm test`: 30 pruebas unitarias, todas superadas.
- Pruebas de extremo a extremo y de seguridad SQL en `tests/`.

## 6. Wix (referencia, no dependencia)

URL: https://headless-skfokzfxpyd-revanaiintelligenc-1412.wix-site-host.com/

Páginas detectadas por resumen de la web pública: Inicio, Ver catálogo, Vender mi propiedad, Verificación, Criterio inmobiliario, Sobre nosotros, Contacto y Blog. Contactos: Rolando y Yanela (WhatsApp).

No recuperado todavía: textos literales, imágenes y logotipos originales, diseño exacto, formularios actuales y los 40 artículos del blog. Se necesitan capturas o acceso al proyecto de Wix.

## 7. Riesgos y duplicaciones

1. El repositorio `CasasCuba` tiene un `index.html` de redirección y un `_redirects` de Netlify. No debe usarse como destino.
2. Netlify tiene dos sitios (`casacuba911` y `casascuba-catalogo`) sin despliegues activos por falta de créditos.
3. `CasasCuba-` es público. Pendiente pasarlo a privado desde GitHub.
4. Contenido de Wix: sin acceso directo, hay que recuperarlo con capturas o copia del propietario.
5. Documentación: los documentos del proyecto describen el catálogo, no la web completa.

## 8. Plan propuesto

- **Fase 1, consolidación:** integrar las páginas dentro de `CasasCuba-` sin duplicar datos ni tablas.
- **Fase 2, diseño y navegación:** Inicio en `/`, catálogo en `/catalogo/` con redirecciones desde las rutas actuales, menú de escritorio y barra inferior en móvil.
- **Fase 3, Inicio:** reconstruir con el contenido recuperado de Wix.
- **Fase 4, catálogo:** validar búsquedas, filtros, fichas, imágenes y contactos.
- **Fase 5, Nosotros y Blog:** recuperar contenidos y los 40 artículos (ES y EN).
- **Fase 6, administración:** módulo de identidad visual y contenido, campañas, vista previa y publicación.
- **Fase 7, validación:** escritorio y Android, ES y EN, formularios, RLS, SEO y ausencia de dependencias de Wix.

## 9. Decisiones pendientes

1. Recuperación del contenido de Wix: capturas o acceso.
2. Dominio: mantener `workers.dev` o comprar uno propio.
3. Netlify: qué hacer con `casacuba911` y `casascuba-catalogo`.
4. Visibilidad: pasar `CasasCuba-` a privado (lo hace el propietario en GitHub).
