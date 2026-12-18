# PROGRESO – CasasCuba Catálogo Inmobiliario

> Bitácora para retomar el trabajo si se interrumpe. Se actualiza tras cada paso.
> Última actualización: 2026-12-16 (sesión de continuación).

## Comandos para verificar el estado (todos desde `casascuba/`)
```bash
npm test                                   # 30+ pruebas unitarias
SHOTS=/ruta/capturas node tests/e2e/publico.cjs   # navegador: catálogo y fichas
SHOTS=/ruta/capturas node tests/e2e/admin.cjs     # navegador: panel
# SQL: ver README §7 (PostgreSQL local con roles anon/authenticated + auth.uid())
```

## Auditoría inicial (ejecutada de nuevo al iniciar esta sesión)
| Prueba | Resultado |
|---|---|
| `node --check` en 15 archivos JS | todos OK |
| `npm test` | 30 de 30 pasan |
| `tests/e2e/publico.cjs` | «PÚBLICO OK» |
| `tests/e2e/admin.cjs` | «ADMIN OK» |
| `schema.sql` en PostgreSQL 16 (1ª y 2ª ejecución) | sin errores (repetible) |
| `tests/seguridad.sql` | «SEGURIDAD OK» |

## Estado de funcionalidades frente al encargo original
**Terminadas y probadas (en entorno de pruebas):** formulario completo de propiedades; galería con subida múltiple, optimización, orden, principal, quitar; ficha pública por propiedad (`/p/` y `/propiedad/`); WhatsApp por representante/propiedad; catálogo con filtros y orden; estados; niveles de verificación (solo admin); estadísticas; duplicar, eliminar con confirmación, buscar, filtrar, CSV, copiar enlace/descripción; SEO, Open Graph, Twitter, Schema.org, sitemap, robots; RLS; README y guía.

**Parciales / limitaciones conocidas:**
- Logotipo oficial: no entregado por el usuario → `public/img/logo.png` pendiente (hay texto de respaldo).
- PDF de ficha: usa «Guardar como PDF» del navegador; solo propiedades con ficha pública.
- Varios idiomas: sitio en español; no hay sistema de traducción aún.
- Home: faltaba una sección explícita de «propiedades recientes».
- Fechas de creación/actualización: se guardan, pero no se veían ambas en el formulario.

**NO verificadas (requieren cuentas reales):** proyecto Supabase real, despliegue Netlify real, `supabase-js` real (se usó un sustituto), teléfonos reales, vista previa real en WhatsApp/Facebook, persistencia entre dispositivos, indexación.

## Hallazgos de la auditoría a corregir (plan incremental)
1. Duplicar propiedad copiaba `verificacion` y `enlaces_fotos` → una copia no debe heredar un nivel de verificación (la verificación nunca se asigna sola).
2. Avisar en el formulario de qué campos son públicos (dirección, observaciones).
3. Mostrar fecha de creación y de última actualización al editar.
4. CSV: evitar fórmulas de Excel en celdas de texto y normalizar el WhatsApp.
5. Inicio: sección «Recién publicadas».
6. Cabecera CSP para `/admin/*` (endurece el panel donde se escribe la contraseña), comprobada en navegador con la misma cabecera de `netlify.toml`.
7. Empaquetar y entregar `.zip`.

## Registro de cambios de esta sesión
| # | Cambio | Archivos | Prueba | Resultado |
|---|---|---|---|---|
| 1 | Duplicar no hereda `verificacion` ni `enlaces_fotos` | `public/js/admin.js` | `tests/e2e/admin.cjs` (aserciones nuevas) + **mutación** (se revirtió el arreglo y la prueba falló, luego se restauró) | superada |
| 2 | Avisos de campos públicos en el formulario | `public/js/admin.js` | `admin.cjs` comprueba el texto | superada |
| 3 | Fechas de creación/actualización al editar | `public/js/admin.js` | `admin.cjs` | superada |
| 4 | CSV: neutraliza fórmulas, WhatsApp en dígitos, BOM con escape `\ufeff` | `public/js/admin.js` | `admin.cjs` + **mutación** (detectada) | superada |
| 5 | Sección «Recién publicadas» (se oculta con filtros/búsqueda) | `public/index.html`, `public/js/catalogo.js` | `tests/e2e/publico.cjs` (orden, estados ocultos, ocultar/mostrar) | superada |
| 6 | CSP en `/admin/*` | `netlify.toml`, `tests/e2e/mock-server.cjs` (lee la cabecera real), `tests/e2e/admin.cjs` | flujo completo con CSP + inyección bloqueada + exactamente 1 bloqueo + **mutación** (`unsafe-inline` detectado) | superada |
| 7 | `tests/run-all.sh` y `tests/RESULTADOS.txt` | `tests/run-all.sh` | ejecución completa | 7 superadas · 0 fallan · 0 omitidas |
| 8 | Documentación | `README.md`, `GUIA-ADMINISTRADOR.md`, `PROGRESO.md` | — | — |

## Resultado de la última ejecución completa
Ver `tests/RESULTADOS.txt` (generado por `bash tests/run-all.sh`).

## Pendiente (requiere al usuario o cuentas reales)
1. **Logotipo oficial** → copiar a `public/img/logo.png`.
2. Crear proyecto Supabase, ejecutar `supabase/schema.sql`, crear admin (README §4, pasos 1–4).
3. GitHub + Netlify con las variables `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SITE_URL` (README §4, pasos 5–6).
4. **Prueba real** (README §4 paso 8): publicar una propiedad, abrir el enlace en otro teléfono con datos móviles, comprobar la vista previa en WhatsApp. Esto es lo único que confirma «los registros persisten» y «el enlace funciona desde otros dispositivos» con servicios reales.
5. Mejoras futuras opcionales: sistema de traducción (otros idiomas), CSP en páginas públicas, PDF generado en servidor, guardar `supabase-js` en `public/vendor/` para no depender de jsDelivr.

## Para continuar si se interrumpe
```bash
cd /home/claude/casascuba && bash tests/run-all.sh   # confirma el estado
cat PROGRESO.md                                       # lee esta bitácora
```


---
# FASE 2 – Logotipo y funciones inspiradas en cubahabitat.com
> Iniciada 2026-12-16 23:23. Se estudió cubahabitat.com y se construyen **equivalentes propios** (textos, diseño y código propios, identidad CasasCuba). No se copian sus textos, fotos, datos, código ni marca.

## Hecho
- [x] Logotipo oficial instalado: `public/img/logo-original.jpg` (intacto), `logo.png` (solo recorte de márgenes negros), `icono-192.png` (emblema casa+corazón del propio logo), `og-inicio.jpg` (1200×630). Aplicado en cabecera, ficha, login/panel y pestañas. Verificado con capturas.
- [x] Ficha: sin foto usa la imagen de marca para compartir. `npm test` 30/30 tras el cambio.

## Plan (marcar al terminar cada bloque)
- [ ] **F2-A** SQL: tabla `solicitudes` (anon solo inserta, columnas limitadas), vistas `conteo_publico`, `mercado_provincia`, `mercado_municipio`; ampliar `tests/seguridad.sql`.
- [ ] **F2-B** `lib/layout.mjs` (cabecera/pie/nav compartidos), `lib/contenido.mjs` (guías, FAQ, privacidad, cómo funciona), `netlify/functions/paginas.mjs` (`/comprar/:provincia`, `/zona/:municipio`, `/tipo/:tipo`, `/presupuesto/:moneda/:max`, `/con/:caracteristica`, `/venta`, `/alquiler`, `/precios`, `/guias`, `/como-funciona`, `/preguntas-frecuentes`, `/privacidad`), sitemap ampliado.
- [ ] **F2-C** Favoritos (localStorage, `/favoritos`) y formularios (`/publicar`, `/quiero-comprar`, `/valoracion`, `/alertas`) → tabla `solicitudes`.
- [ ] **F2-D** Portada ampliada + `inicio.mjs` (og:image/canonical absolutos).
- [ ] **F2-E** Panel: bandeja «Solicitudes».
- [ ] **F2-F** Pruebas e2e/SQL/unitarias ampliadas, `run-all.sh`, README/guía, zip.

## Decisiones y exclusiones (a propósito)
- **No incluido ahora:** mapa (requiere coordenadas por propiedad y proveedor de teselas), versión en inglés, calculadora de impuestos y citas de la ley de vivienda (no puedo verificar tasas ni normas vigentes). Las guías son listas de comprobación **generales**, sin cifras legales; deben ser revisadas por un notario/abogado antes de darlas por definitivas.
- **Alertas:** se guarda la búsqueda y el contacto en `solicitudes`; el aviso lo envía el equipo (manual o por Zapier en el futuro). No hay envío automático todavía.
- **Antispam de formularios:** campo trampa + límites de tamaño en la base de datos. **Sin CAPTCHA todavía** (riesgo: alguien puede llenar la tabla; mitigación futura: Cloudflare Turnstile).
- **Precios medios:** mediana de precios *solicitados* por moneda y operación, nunca convertidos; solo se muestran con ≥3 anuncios con precio.
