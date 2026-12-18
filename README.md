# CasasCuba – Catálogo Inmobiliario

**Propiedades verificadas. Gestión profesional.**

Catálogo inmobiliario real, persistente y administrable para CasasCuba Real Estate.
Publicas desde el teléfono, obtienes un enlace corto por propiedad (`/p/CC-0001`) y el comprador te escribe por WhatsApp al representante asignado.

> Para el uso diario (añadir propiedades, subir fotos desde Android, compartir) lee **`GUIA-ADMINISTRADOR.md`**.
> Este archivo explica cómo montar y publicar el sistema por primera vez.

---

## 1. Arquitectura

| Parte | Tecnología | Dónde vive | Coste inicial |
|---|---|---|---|
| **Aplicación pública** (catálogo, fichas) | HTML/CSS/JS sin compilar + funciones de Netlify | Netlify | Plan gratuito |
| **Panel administrativo privado** | HTML/JS en `/admin/` + Supabase Auth | Netlify (mismo sitio) | Gratis |
| **Base de datos** | PostgreSQL de Supabase (+ seguridad RLS) | Supabase | Plan gratuito |
| **Fotografías** | Supabase Storage (bucket `fotos`) | Supabase | Plan gratuito |
| **Código y publicación automática** | GitHub → Netlify (cada cambio se despliega solo) | GitHub | Gratis |

Cómo fluye todo:

```
Tu teléfono ──► /admin/ ──(login)──► Supabase (datos + fotos)
                                           ▲
Comprador ──► /  (catálogo, filtros) ──────┤ lee solo lo publicado
Comprador ──► /p/CC-0001 ──► función Netlify ──► HTML completo con SEO,
                                                 Open Graph y Schema.org
Comprador ──► botón WhatsApp ──► wa.me/<número del representante de ESA propiedad>
```

**Por qué las fichas se generan en el servidor:** WhatsApp, Facebook, Google y los sistemas de IA no ejecutan JavaScript de forma fiable. La función `netlify/functions/ficha.mjs` devuelve la ficha ya escrita en HTML (título, foto, precio, datos estructurados), así que al pegar el enlace aparece la vista previa con foto, título y precio.

**Seguridad (lo importante):**
- Los visitantes solo pueden **leer** propiedades publicadas, reservadas, vendidas o alquiladas. Borradores, pendientes y retiradas son invisibles para ellos, también por la API.
- Solo los usuarios listados en la tabla `admins` pueden escribir. Está comprobado con pruebas contra PostgreSQL (`tests/seguridad.sql`).
- En el navegador solo existe la clave pública (`anon`/`publishable`). **La clave `service_role` no se usa nunca y no debe copiarse en ningún sitio.**
- El nivel de verificación nunca se asigna solo: queda vacío hasta que el administrador lo elige. Al **duplicar** una propiedad, la copia **no** hereda el nivel de la original.
- El panel `/admin/` lleva una política de seguridad de contenido (CSP, en `netlify.toml`): solo ejecuta scripts propios y la librería de Supabase, y no puede incrustarse en otras webs. Probada en navegador con la misma cabecera. Las páginas públicas aún no tienen CSP (usan pequeños scripts en línea); sería un endurecimiento futuro.
- El panel avisa de qué campos son **públicos** (dirección, observaciones…): no escribas datos privados del propietario ni notas internas.

---

## 2. Qué es gratis, límites y costes futuros

> Datos de las páginas oficiales consultadas el 15/12/2026. Los planes cambian: confírmalos antes de depender de ellos.
> Fuentes: [Supabase Pricing](https://supabase.com/pricing) · [Netlify – credit-based plans](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) · [Netlify Pricing](https://www.netlify.com/pricing/)

### Supabase – plan Free
| Límite | Valor | Qué significa para CasasCuba |
|---|---|---|
| Base de datos | 500 MB | De sobra: miles de propiedades (solo texto). |
| Almacenamiento de archivos | **1 GB** | **El límite que primero notarás.** Ver cálculo abajo. |
| Transferencia (egress) | 5 GB + 5 GB en caché | Cada vez que alguien ve fotos se descuenta. |
| Usuarios activos | 50 000 | Irrelevante (solo entra el equipo). |
| **Pausa por inactividad** | **Se pausa tras 1 semana sin actividad** | **Importante**: si nadie usa el sistema durante una semana, el catálogo deja de responder hasta que reactives el proyecto en el panel de Supabase. Ver «Evitar la pausa». |
| Copias de seguridad automáticas | No incluidas | Hay que hacerlas tú (sección 9). |
| Proyectos activos | 2 | Con uno basta. |

**Cálculo orientativo de fotos** (estimación, no medición real): el panel reduce cada foto a 1600 px (JPEG calidad 82) y crea una miniatura de 480 px. En mis pruebas con imágenes sintéticas dio ≈ 260 KB + 44 KB por foto; las fotos reales de móvil suelen quedar entre 150 y 450 KB. Con unas 10 fotos por propiedad (≈ 3 MB):

- **~300 propiedades por cada 1 GB.**
- Si necesitas más espacio sin pagar: baja la calidad en `public/js/admin.js` (`redimensionar(img, 1600, 0.82)` → `1280, 0.75` ≈ la mitad de peso), o limita las fotos por propiedad.
- Cuando superes 1 GB o 5 GB de transferencia, el paso natural es el plan **Pro de Supabase** (consulta el precio actual en su web; incluye más almacenamiento, sin pausas y con copias diarias).

**Evitar la pausa:** cualquier petición a la base de datos cuenta como actividad. Con visitas regulares no se pausará, pero en semanas tranquilas puede ocurrir. Opciones: (a) plan Pro; (b) una tarea programada semanal que abra `https://TU-SITIO/sitemap.xml` (esa dirección consulta la base de datos). Como prefieres automatizar en Zapier, un Zap con «Schedule by Zapier → cada semana» + «Webhooks → GET» a esa URL lo resuelve sin coste de programación. Yo no he creado ese Zap.

### Netlify – plan Free (basado en créditos)
| Concepto | Valor |
|---|---|
| Créditos incluidos | **300 al mes, con límite duro** (sin recarga automática en Free) |
| Ancho de banda web | 1 GB = 20 créditos |
| Peticiones web (incluye funciones) | 10 000 peticiones = 2 créditos |
| Cómputo de funciones | 1 GB-hora = 10 créditos |
| Despliegue a producción | 15 créditos cada uno |
| Previews y despliegues fallidos | no consumen créditos |

Las cuentas creadas **antes del 4/09/2025** siguen en el plan antiguo (Legacy), con otros límites. Qué te toca lo ves en *Netlify → Billing*.

**Qué consume este proyecto en Netlify:** cada ficha abierta es una petición a una función; las fichas se guardan 60 s en la caché de Netlify, y las fotos **no** pasan por Netlify (las sirve Supabase). Los despliegues cuestan 15 créditos: **no hagas decenas de cambios de código al día**. Añadir propiedades desde el panel **no** provoca despliegues. Con 300 créditos tienes margen amplio para un negocio pequeño o mediano; si Netlify alcanza el límite, el sitio se pausa hasta el mes siguiente salvo que cambies de plan (precio: ver [netlify.com/pricing](https://www.netlify.com/pricing/)).

### Dominio propio (futuro)
Un dominio (`casascuba.com`, etc.) cuesta alrededor de una cuota anual en el registrador que elijas. El resto sigue gratis.

---

## 3. Qué hay en el proyecto

```
casascuba/
├─ public/                  ← lo que se publica
│  ├─ index.html            catálogo público (buscador, filtros, destacadas)
│  ├─ admin/index.html      panel privado
│  ├─ css/ app.css admin.css
│  ├─ js/  shared.js catalogo.js admin.js
│  └─ img/ logo.png         ← PON AQUÍ EL LOGOTIPO OFICIAL (ver paso 7)
├─ netlify/functions/       ficha (/p/… y /propiedad/…), sitemap.xml, robots.txt, /config.js
├─ lib/                     generación de la ficha y acceso de lectura a Supabase
├─ supabase/schema.sql      tablas, seguridad, almacenamiento
├─ tests/                   pruebas automáticas (npm test)
├─ netlify.toml
└─ .env.example
```

No hay paso de compilación ni dependencias de npm.

---

## 4. Puesta en marcha (≈ 30 minutos)

### Paso 1 · Crear el proyecto en Supabase
1. Entra en <https://supabase.com> → **New project**. Elige un nombre (p. ej. `casascuba`), una contraseña de base de datos (guárdala) y la región más cercana a tu público.
2. Abre **SQL Editor → New query**, pega **todo** el contenido de `supabase/schema.sql` y pulsa **Run**. Puedes ejecutarlo de nuevo sin perder datos.
3. Comprueba en **Table Editor** que existen `propiedades`, `fotos`, `representantes` (con Rolando y Yanela), `ubicaciones`, `config`, `admins`, y en **Storage** el bucket `fotos` (público de lectura).

### Paso 2 · Crear tu usuario administrador
1. **Authentication → Users → Add user → Create new user**: tu correo y una contraseña larga. Marca «Auto Confirm User».
2. **Importante:** en **Authentication → Sign In / Providers** desactiva **«Allow new users to sign up»**, para que nadie más pueda crearse cuenta.
   (Aun así nadie podría escribir datos sin estar en `admins`, pero es mejor cerrarlo.)
3. Repite para cada persona que vaya a administrar (Rolando, Yanela…).

### Paso 3 · Autorizar al administrador
En **SQL Editor**, con tu correo:

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'TU-CORREO@ejemplo.com';
```

Repítelo por cada administrador. Sin este paso el panel mostrará «Sin permisos».

### Paso 4 · Copiar las claves públicas
En Supabase: **Project Settings → API** (o *API Keys*). Necesitas solo:
- **Project URL** (`https://xxxx.supabase.co`)
- La clave **anon public** (o *publishable*).

**No uses ni copies la clave `service_role`/`secret`.** Estas dos claves públicas se configurarán en Netlify, no en el código.

### Paso 5 · Subir el código a GitHub
1. Crea un repositorio **privado** en <https://github.com/new> (p. ej. `casascuba-catalogo`).
2. Sube el contenido de la carpeta `casascuba/` (en el repositorio, arrastrando los archivos desde la web: *Add file → Upload files*; o con `git`). El `.gitignore` ya excluye archivos `.env`.

### Paso 6 · Publicar en Netlify
1. <https://app.netlify.com> → **Add new project → Import an existing project → GitHub** → elige el repositorio.
2. La configuración se lee de `netlify.toml` (carpeta `public`, funciones en `netlify/functions`). No hay comando de build.
3. Antes de desplegar: **Site configuration → Environment variables** y añade:

| Variable | Valor |
|---|---|
| `SUPABASE_URL` | la Project URL del paso 4 |
| `SUPABASE_ANON_KEY` | la clave anon/publishable del paso 4 |
| `SITE_URL` *(opcional)* | `https://casascuba911.netlify.app` (o tu dominio propio) |

4. **Deploy**. Después, en **Domain management → Options → Edit project name**, pon `casascuba911` para obtener `https://casascuba911.netlify.app` (si ese nombre está libre).
5. Desde ahora, **cada cambio que subas a GitHub se publica solo.**

### Paso 7 · Logotipo oficial
Copia tu logotipo (PNG, idealmente con fondo transparente) como `public/img/logo.png` y súbelo a GitHub. El sitio lo muestra sin modificarlo ni recortarlo. Mientras no exista, aparece el nombre «CasasCuba Real Estate» en texto. **No incluí ningún logotipo porque no me lo diste: no he diseñado ni imitado ninguno.**

### Paso 8 · Probar
1. Abre `https://TU-SITIO/admin/`, entra con tu correo y contraseña.
2. **Añadir propiedad →** título, tipo, operación, precio, 2-3 fotos → **PUBLICAR**.
3. Copia el enlace que aparece y ábrelo **desde otro teléfono** (con datos móviles, no en tu Wi-Fi).
4. Pega el enlace en un chat de WhatsApp: debe mostrar foto, título y precio (WhatsApp guarda la vista previa en caché; si cambias la foto principal, tarda en actualizarse).
5. Comprueba `https://TU-SITIO/sitemap.xml` y `https://TU-SITIO/robots.txt`.

---

## 5. Dominio propio (más adelante)
1. Netlify → **Domain management → Add a domain** y sigue los pasos DNS.
2. Cambia la variable `SITE_URL` a `https://tudominio.com` y vuelve a desplegar.
3. Los enlaces (`/p/CC-0001`), el sitemap, las etiquetas canónicas y Open Graph se adaptan solos. Los enlaces antiguos de `netlify.app` seguirán funcionando.

---

## 6. SEO y GEO (lo implementado)
- Título y meta descripción únicos por propiedad, URL amigable, `canonical`, HTML semántico, `lang="es"`.
- Open Graph y Twitter Cards con foto principal, título, precio, ubicación y descripción breve.
- Datos estructurados **Schema.org** (`RealEstateListing` + `Offer` + `Place`/`House`/`Apartment` + agencia `RealEstateAgent`), con estado de disponibilidad, referencia, ubicación, tipo y características.
- `sitemap.xml` automático (solo propiedades publicadas/reservadas, con imagen) y `robots.txt` que permite a buscadores y rastreadores de IA leer el catálogo público y excluye `/admin/`.
- Propiedades vendidas/alquiladas: la ficha sigue abierta con un aviso, pero con `noindex`, y no sale en el catálogo ni en el sitemap. Las retiradas y los borradores devuelven 404.
- **No se garantiza** aparecer en Google, Bing, ChatGPT Search u otros: solo se dejan las condiciones técnicas correctas. Puedes dar de alta el sitio en Google Search Console y Bing Webmaster Tools y enviar el sitemap para acelerar el descubrimiento.
- Limitación conocida: el listado de la página de inicio se carga con JavaScript; lo que se indexa con más fiabilidad son las fichas individuales (HTML completo) y el sitemap.
- La moneda **MLC no existe en el estándar ISO 4217**, por eso en los datos estructurados se indica como texto y no como `priceCurrency`. USD, EUR y CUP sí van como moneda estándar. Los precios nunca se convierten.

---

## 7. Pruebas
```bash
bash tests/run-all.sh                 # ejecuta TODO y guarda el resultado en tests/RESULTADOS.txt
# o por separado:
npm test                              # 30 pruebas: utilidades, ficha, SEO, funciones
node tests/e2e/publico.cjs            # navegador: catálogo, filtros, recién publicadas, ficha, galería (requiere Playwright)
node tests/e2e/admin.cjs              # navegador: panel completo con cliente Supabase simulado y la CSP real
psql … -f tests/seguridad.sql         # seguridad RLS en un PostgreSQL de pruebas
```
`tests/RESULTADOS.txt` contiene el resultado de la última ejecución completa realizada antes de la entrega (las pruebas no ejecutables se marcan como OMITIDA, nunca como superadas). Ver «Qué se probó y qué no» abajo.

## 8. Qué se probó y qué NO

**Probado (en un entorno de pruebas):**
- 30 pruebas automáticas: formato de precios sin conversión, números de WhatsApp, mensaje preparado, número según representante, consulta de filtros, ficha con SEO/Open Graph/Schema.org, escapado contra XSS, sitemap, robots, funciones de Netlify.
- Navegador (Chromium, emulando un Pixel 7 y escritorio): catálogo con filtros y orden reales, ficha, galería ampliable, copiar enlace, 404 para borrador/retirada, aviso de vendida/reservada, sin desbordamiento horizontal.
- Panel en el navegador: login (credenciales malas y buenas), usuario sin permisos, crear propiedad con fotos PNG de ~4,3 MB (se optimizan a ~260 KB + miniatura 44 KB), reordenar, foto principal, quitar, publicar, cambiar estado, buscar, editar precio sin cambiar la referencia, duplicar, eliminar con confirmación (borra también los archivos), exportar CSV (sin fórmulas de Excel activas en los textos; WhatsApp normalizado), la copia duplicada sin nivel de verificación, fechas de creación/actualización, CSP activa sin romper el panel, representantes y mensaje de WhatsApp, ubicaciones, configuración, estadísticas.
- **Base de datos:** `schema.sql` se aplicó dos veces sobre un PostgreSQL 16 real (es repetible), y las políticas se probaron con roles «anon», «usuario normal» y «administrador»: el visitante solo lee lo público y no puede escribir, el usuario normal tampoco, solo el administrador escribe; la referencia no cambia al editar; una sola foto principal. Esta prueba encontró y corrigió un error real (el disparador de referencias no tenía permiso sobre su secuencia).

**NO probado (no tuve acceso a ello desde aquí):**
- Un proyecto **real** de Supabase ni un despliegue **real** en Netlify. La base de pruebas imita Supabase (roles y `auth.uid()`), y el panel se probó con un sustituto en memoria de la librería `supabase-js`. Por eso el primer despliegue puede revelar pequeños ajustes (nombres de claves, ajustes del panel de Supabase…). Haz el **Paso 8** completo y dime qué ves.
- La librería oficial `supabase-js` (se carga desde jsDelivr, versión fija 2.45.4). Si prefieres no depender de ese servidor, descárgala y guárdala en `public/vendor/` y cambia la línea `<script>` de `public/admin/index.html`.
- Teléfonos Android/iPhone reales (solo emulación), la vista previa real en WhatsApp/Facebook/Telegram, ni la indexación en Google/Bing/IA.
- Subir fotos HEIC de iPhone sin conversión (Safari las convierte a JPEG al elegirlas; no verificado).
- La descarga en PDF usa el diálogo de impresión del navegador («Guardar como PDF»): funciona para propiedades publicadas, reservadas, vendidas o alquiladas (los borradores no tienen ficha pública).
- **Multi-idioma:** el panel y el sitio están completamente en español y la página declara `lang="es"`, pero los textos están dentro del código y **no** hay aún un sistema de traducción. Añadir otro idioma requerirá extraer esos textos; la estructura (módulos separados, sin textos mezclados con la lógica de datos) lo facilita.

---

## 9. Copias de seguridad
El plan gratuito de Supabase **no hace copias automáticas**. Haz estas tres cosas:

1. **Datos (cada semana o tras muchos cambios):** Panel → *Todas las propiedades* → **Exportar a CSV (Excel)**. Guarda el archivo en tu ordenador y en Google Drive. Es un listado legible por Excel; no sirve para restaurar fotos.
2. **Base de datos completa (cada mes):** en Supabase → **Connect** copia la cadena de conexión y, en un ordenador con PostgreSQL instalado:
   ```bash
   pg_dump "postgresql://postgres:TU_CONTRASEÑA@db.xxxx.supabase.co:5432/postgres" --schema=public -Fc -f casascuba-$(date +%F).dump
   ```
   (Si tu red no admite IPv6, usa la cadena «Session pooler» que ofrece Supabase.) Para restaurar: ejecuta `schema.sql` en un proyecto nuevo y usa `pg_restore`.
3. **Fotografías:** en Supabase → **Storage → fotos** puedes descargar carpetas. Como las fotos originales están también en la galería de tu teléfono, conserva allí las originales o en Google Fotos.

Código: ya está respaldado en GitHub.
Cuando el negocio crezca, el plan **Pro** de Supabase incluye copias diarias.

## 10. Mantenimiento rápido
- **Nuevo administrador:** crear usuario (paso 2) + `insert into public.admins …` (paso 3).
- **Cambiar números de WhatsApp o añadir representantes:** Panel → *Configuración de WhatsApp*.
- **Cambiar textos de la portada:** Panel → *Configuración del catálogo*.
- **Colores:** variables al inicio de `public/css/app.css` (`--oro`, `--negro`…). El dorado es mate a propósito.
- **Sospecha de clave filtrada:** Supabase → Project Settings → API → regenerar claves, y actualizar las variables en Netlify.
