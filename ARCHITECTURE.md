# ARCHITECTURE – CasasCuba Catálogo Inmobiliario

Última actualización: 2026-12-17

## Visión general

```
Navegador (público y panel)            Netlify (CDN + Functions)            Supabase (free)
─────────────────────────────          ─────────────────────────            ───────────────
public/index.html, catalogo.js   ──►   /rest/v1 (PostgREST, anon key)  ──►  Postgres + RLS
public/admin/index.html, admin.js ──►  Auth (login admin)               ──►  Auth
public/js/shared.js (UMD window.CC)    netlify/functions/*.mjs          ──►  Storage bucket "fotos"
                                       ficha, sitemap, robots, env-config
```

- Sin paso de compilación ni dependencias npm en producción.
- Despliegue: GitHub → Netlify (automático al hacer push).
- Clave pública (`SUPABASE_ANON_KEY`) solo en el navegador; nunca `service_role`.

## Variables de entorno (Netlify)

| Variable | Uso |
|---|---|
| `SUPABASE_URL` | URL del proyecto |
| `SUPABASE_ANON_KEY` | Clave pública (`eyJ…` legacy o `sb_publishable_…`) |
| `SITE_URL` | Opcional; dominio canónico |

`/config.js` (función `env-config`) expone `window.CC_ENV` solo con esas variables públicas.

## Cabeceras

- `lib/data.mjs` → `cabeceras(anonKey)`: envía `Authorization: Bearer` solo si la clave empieza por `eyJ`; las claves `sb_publishable_` van solo en `apikey`.
- `netlify.toml`: `/admin/*` lleva `X-Robots-Tag`, `no-store` y CSP (`script-src 'self' https://cdn.jsdelivr.net`, `connect-src 'self' https://*.supabase.co`, `frame-ancestors 'none'`, etc.).

## Rutas (netlify.toml / funciones)

| Ruta | Función | Notas |
|---|---|---|
| `/p/:ref`, `/propiedad/:ref` | `ficha.mjs` | HTML renderizado en servidor; caché CDN 60 s |
| `/sitemap.xml` | `sitemap.mjs` | |
| `/robots.txt` | `robots.mjs` | |
| `/config.js` | `env-config.mjs` | |
| `/admin/*` | estático | con CSP |

## Base de datos (supabase/schema.sql, idempotente)

Tablas: `admins`, `representantes`, `propiedades`, `fotos`, `ubicaciones`, `config`, `solicitudes` (fase 2).
Vistas: `ubicaciones_publicas`, `conteo_publico`, `mercado_provincia`, `mercado_municipio` (fase 2; `security_invoker`).
Funciones: `is_admin()` (SECURITY DEFINER). Trigger `propiedades_before_write` (SECURITY DEFINER, `search_path = public`).
Índice único parcial: una sola foto principal por propiedad.
Referencia (`CC-0001`) nunca cambia al editar.

Permisos clave:
- `anon`: lee propiedades publicadas y vistas públicas; inserta en `solicitudes` solo columnas `tipo, nombre, contacto, canal, datos` y solo con `estado='nueva'` y `notas is null`.
- `authenticated` admin: gestión completa.
- Visitante: no lee `solicitudes`, no modifica nada.

Storage: bucket `fotos` (público para lectura, escritura solo admin).

## Frontend

- `public/js/shared.js`: lógica compartida (TIPOS, ESTADOS, formatoPrecio, normalizarWhatsApp, mensajeWhatsApp, numeroDeContacto, consultaCatalogo).
- `public/js/catalogo.js`: catálogo, filtros en URL, «Recién publicadas».
- `public/js/admin.js`: panel (hash routing, redimensionado de imágenes en cliente, CSV con `;`, BOM y neutralización de fórmulas).
- supabase-js 2.45.4 desde jsDelivr (dependencia externa; no probada con servicio real).

## Pruebas

- `npm test` → `node --test "tests/*.test.mjs"` (30 pruebas unitarias).
- e2e: `tests/e2e/mock-server.cjs` sirve `public/`, ejecuta las funciones reales y simula filtros PostgREST; `fake-supabase-js.js` sustituye a supabase-js.
- SQL: `schema.sql` (dos ejecuciones) y `seguridad.sql` sobre PostgreSQL 16 local con roles imitando Supabase.
- `bash tests/run-all.sh` ejecuta todo y escribe `tests/RESULTADOS.txt`.

## Límites conocidos

- Sin CAPTCHA en formularios (previsto: Cloudflare Turnstile).
- Sin copias de seguridad automáticas en el plan gratuito de Supabase; el proyecto se pausa tras una semana de inactividad.
- Netlify plan gratuito por créditos.
