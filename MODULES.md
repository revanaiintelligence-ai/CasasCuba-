# MODULES – mapa de módulos de CasasCuba

Última actualización: 2026-12-17

Cada módulo indica: estado, archivos, dependencias, tablas/vistas Supabase, permisos y pruebas.
Estado: **Terminado** = probado en entorno de pruebas · **Parcial** · **Pendiente** · **Documentado** = solo descrito.
Ninguno está verificado contra Supabase, Netlify o GitHub reales.

## 1. Catálogo público
- **Estado:** Terminado (pruebas e2e).
- **Funciones:** listado de propiedades publicadas, filtros (tipo, operación, ubicación, precio, verificación), orden, búsqueda, sección «Recién publicadas».
- **Archivos:** `public/index.html`, `public/css/app.css`, `public/js/catalogo.js`, `public/js/shared.js`.
- **Dependencias:** Módulo 2 (datos de tarjetas), Módulo 10 (config).
- **Tablas/vistas:** `propiedades` (lectura pública de publicadas), `fotos`, `ubicaciones_publicas`.
- **Permisos:** anónimo, solo lectura.
- **Pruebas:** `tests/e2e/publico.cjs`, `tests/shared.test.mjs`.

## 2. Fichas individuales de propiedades
- **Estado:** Terminado.
- **Funciones:** ficha pública `/p/CC-0001` y `/propiedad/CC-0001`, WhatsApp por representante, compartir (copiar, WhatsApp, Facebook, Telegram, email), Open Graph, Schema.org `RealEstateListing`.
- **Archivos:** `lib/ficha.mjs`, `netlify/functions/ficha.mjs`, `lib/data.mjs`.
- **Dependencias:** Módulo 1, Módulo 9 (SEO), Módulo 4 (datos de propiedad).
- **Tablas:** `propiedades`, `fotos`, `representantes`, `config`.
- **Permisos:** anónimo, solo propiedades publicadas.
- **Pruebas:** `tests/ficha.test.mjs`, `tests/functions.test.mjs`, `tests/e2e/publico.cjs`.

## 3. Panel administrativo
- **Estado:** Terminado en pruebas, **con un fallo activo** en `tests/e2e/admin.cjs` (clic en PUBLICAR interceptado por `#sec-fotos`).
- **Funciones:** login, panel general con contadores, alta/edición/duplicar/eliminar propiedades, búsqueda, filtros por estado, estadísticas, CSV, copiar enlaces y descripciones, configuración de WhatsApp y catálogo.
- **Archivos:** `public/admin/index.html`, `public/css/admin.css`, `public/js/admin.js`, cabecera CSP en `netlify.toml`.
- **Dependencias:** supabase-js (jsDelivr), Módulo 4, Módulo 10.
- **Tablas:** todas las de gestión; `admins`.
- **Permisos:** solo usuarios en `admins` (`is_admin()`).
- **Pruebas:** `tests/e2e/admin.cjs` (fallando), `tests/e2e/fake-supabase-js.js`.

## 4. Captación inmobiliaria (gestión de propiedades)
- **Estado:** Terminado en pruebas (alta completa, galería, niveles de verificación, estados).
- **Funciones:** referencia automática CC-0001, tipo, operación, estado (7), ubicación, precio en USD/EUR/MLC/CUP sin conversión, características, descripción, dirección y observaciones (solo privadas), niveles de verificación (solo admin, nunca automáticos), enlaces de fotos externas.
- **Archivos:** `public/js/admin.js`, `supabase/schema.sql` (tabla `propiedades`, trigger de referencia).
- **Tablas:** `propiedades`, `fotos`, `ubicaciones`.
- **Permisos:** admin escribe; público no ve dirección ni observaciones.
- **Pruebas:** `admin.cjs`, `tests/seguridad.sql`.

## 5. Gestión de agentes (representantes)
- **Estado:** Parcial. Existen representantes (Rolando, Yanela, número propio) para WhatsApp; **no hay gestión de cuentas de agentes ni permisos por agente**.
- **Archivos:** `public/js/admin.js` (configuración), `schema.sql` (`representantes`).
- **Tablas:** `representantes`.
- **Pendiente:** alta de agentes, asignación de propiedades a agentes, permisos por agente.

## 6. Solicitudes de compradores y propietarios
- **Estado:** Parcial. Tabla y permisos diseñados en SQL (F2-A, prueba de seguridad fallando). Formularios y bandeja de panel **no hechos** (F2-C, F2-E).
- **Tipos previstos:** publicar propiedad, comprar, valoración, alerta de propiedades, contacto general.
- **Funciones previstas:** consultar, identificar tipo, ver contacto y fecha, marcar atendida/descartada, notas internas, historial.
- **Archivos previstos:** `public/js/formularios.js`, sección en `admin.js`.
- **Tablas:** `solicitudes`.
- **Permisos:** anónimo solo inserta (columnas `tipo, nombre, contacto, canal, datos`, `estado='nueva'`, `notas is null`); admin gestiona todo.
- **Pendiente:** F2-A (arreglar `tests/seguridad.sql`), F2-C, F2-E.

## 7. Alertas y búsquedas
- **Estado:** Pendiente. Solo se prevé guardar la búsqueda y el contacto en `solicitudes`; el aviso lo envía el equipo de forma manual. Sin envío automático.
- **Pendiente:** formulario de alerta (F2-C), envío (manual o Zapier en el futuro).

## 8. Inteligencia de mercado
- **Estado:** Parcial. Vistas SQL diseñadas (`mercado_provincia`, `mercado_municipio`, `conteo_publico`); páginas `/precios` no hechas (F2-B).
- **Reglas:** medianas de precios solicitados por moneda y operación; nunca convertidas; solo con ≥3 anuncios con precio.
- **Pendiente:** página `/precios`, contadores en portada.

## 9. SEO y GEO
- **Estado:** Terminado para fichas (OG, Twitter, Schema.org, canonical, sitemap, robots). Parcial para landings.
- **Archivos:** `lib/ficha.mjs`, `netlify/functions/sitemap.mjs`, `netlify/functions/robots.mjs`.
- **Pendiente:** landings por provincia/zona/tipo/presupuesto (F2-B), portada con datos absolutos (F2-D).
- **Nota:** no se garantiza indexación ni citas en sistemas de IA.

## 10. Seguridad y administración de usuarios
- **Estado:** Terminado en pruebas para RLS, CSP y CSV. Gestión de usuarios admin: manual (alta en tabla `admins` según README).
- **Archivos:** `supabase/schema.sql`, `tests/seguridad.sql`, `netlify.toml`, `netlify/functions/env-config.mjs`, `lib/data.mjs`.
- **Pendiente:** prueba SQL de seguridad (fallando), CAPTCHA (Turnstile) en formularios, revisión de claves antes de subir a GitHub.

## Dependencias entre módulos

```
10 Seguridad ─► 3 Panel ─► 4 Captación ─► (tabla propiedades) ─► 1 Catálogo ─► 2 Fichas ─► 9 SEO
                  └────────► 6 Solicitudes ─► 7 Alertas
                                             8 Mercado ◄── 4 (precios)
```

Regla de trabajo: al tocar un módulo, revisar sus dependencias antes (sección "Dependencias") y no cambiar tablas, políticas RLS ni identificadores compartidos sin justificarlo.
