# NEXT_STEPS – próximos pasos

Última actualización: 2026-12-17

## Paso 0 – Confirmar estado (siempre primero)

```bash
cd /home/claude/casascuba
bash tests/run-all.sh
cat PROJECT_STATUS.md
```

## Paso 1 – Arreglar las dos pruebas que fallan

1. **SQL** `tests/seguridad.sql` (línea ~152): renombrar la variable PL/pgSQL `n` (p. ej. `v_n`) para que no choque con la columna `n` de la vista. Volver a ejecutar hasta ver «SEGURIDAD OK». No cambiar `supabase/schema.sql` por este motivo.
2. **E2E** `tests/e2e/admin.cjs` (clic en `#b-publicar`, línea ~90): localizar por qué `details#sec-fotos` queda encima del botón en la secuencia completa (usar `document.elementFromPoint` justo antes del clic, o captura en el fallo). Corregir el CSS/JS. **No ocultar la prueba.**
3. Con ambas en verde: marcar F2-A en `PROGRESO.md`.

## Paso 2 – Terminar fase 2

- **F2-B:** `lib/layout.mjs` (cabecera y pie compartidos), `lib/contenido.mjs` (guías, FAQ, privacidad, cómo funciona), `netlify/functions/paginas.mjs` (rutas: `/precios`, `/guias`, `/como-funciona`, `/preguntas-frecuentes`, `/privacidad`, `/comprar/:provincia`, `/zona/:municipio`, `/tipo/:tipo`, `/presupuesto/:moneda/:max`, `/con/:caracteristica`, `/venta`, `/alquiler`), sitemap ampliado.
- **F2-C:** `public/js/favoritos.js` (localStorage `cc_fav`) y `public/js/formularios.js` (POST a `/rest/v1/solicitudes`, campo trampa, tiempo mínimo, mensaje de éxito).
- **F2-D:** portada ampliada; `netlify/functions/inicio.mjs` opcional.
- **F2-E:** bandeja «Solicitudes» en el panel (filtros, enlaces de contacto, marcar atendida/descartada, notas, historial). Añadir `solicitudes` a `tests/e2e/fake-supabase-js.js`.
- **F2-F:** ampliar pruebas, `run-all.sh`, README, GUIA-ADMINISTRADOR.md, PROGRESO.md, ZIP.

## Paso 3 – Continuidad y respaldo (requiere autorización para GitHub)

1. Actualizar `CHANGELOG.md` con cada cambio.
2. Inicializar git en `/home/claude/casascuba` y revisar que `.env` no esté incluido (`.gitignore` ya lo excluye).
3. Subir a `revanaiintelligence-ai/CasasCuba` **solo cuando el usuario lo autorice**.
4. Generar ZIP de respaldo independiente.
5. Guardar estado en Supabase: requiere URL del proyecto y una clave que el usuario decida compartir (nunca `service_role` en el código). Hasta entonces, el respaldo es el ZIP y los documentos de este repositorio.

## Paso 4 – Pendiente de decisiones del usuario

- Logotipo: ya instalado; confirmar si es el definitivo.
- Gestión de agentes (alta, asignación de propiedades, permisos por agente): alcance a definir.
- Alertas: ¿envío manual o automatizado con Zapier?
- CAPTCHA (Cloudflare Turnstile) para formularios públicos.
- Revisión de las guías por notario o abogado antes de publicarlas.

## Pruebas reales que solo el usuario puede hacer

Crear proyecto Supabase, ejecutar `supabase/schema.sql`, crear admin, configurar Netlify (README §4), publicar una propiedad y abrir el enlace desde otro teléfono con datos móviles.
