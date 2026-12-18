#!/usr/bin/env bash
# Ejecuta TODAS las pruebas y guarda el resultado en tests/RESULTADOS.txt
# Uso:  bash tests/run-all.sh        (desde la carpeta casascuba/)
# Requisitos: Node 18+; Playwright (para las pruebas de navegador); PostgreSQL 16 local (para la de seguridad SQL).
# Las pruebas que no puedan ejecutarse se marcan como OMITIDA, nunca como superadas.
cd "$(dirname "$0")/.." || exit 1
OUT=tests/RESULTADOS.txt; SHOTS=$(mktemp -d); export SHOTS
PASS=0; FAIL=0; SKIP=0
{
echo "CasasCuba – resultados de pruebas"; echo "Fecha: $(date '+%Y-%m-%d %H:%M:%S %z')"; echo "Node: $(node --version)"; echo
paso() { # nombre, comando...
  local n="$1"; shift; local log; log=$("$@" 2>&1); local rc=$?
  if [ $rc -eq 0 ]; then echo "[SUPERADA]  $n"; PASS=$((PASS+1)); else echo "[FALLA]     $n (código $rc)"; echo "$log" | tail -15 | sed 's/^/      /'; FAIL=$((FAIL+1)); fi
  LAST="$log"
}
paso "Sintaxis JS (todos los archivos)" bash -c 'for f in public/js/*.js lib/*.mjs netlify/functions/*.mjs tests/*.mjs tests/e2e/*.cjs; do node --check "$f" || exit 1; done'
paso "Pruebas unitarias (npm test)" npm test --silent; echo "      $(echo "$LAST" | grep -E '^# (tests|pass|fail)' | tr '\n' ' ')"
if node -e "require('playwright')" 2>/dev/null; then
  paso "Navegador: catálogo público y fichas" node tests/e2e/publico.cjs
  paso "Navegador: panel de administración (con CSP real de netlify.toml)" node tests/e2e/admin.cjs
else echo "[OMITIDA]   Pruebas de navegador (Playwright no disponible)"; SKIP=$((SKIP+2)); fi
PGB=/usr/lib/postgresql/16/bin
if [ -x $PGB/initdb ] && command -v runuser >/dev/null && id postgres >/dev/null 2>&1 && [ "$(id -u)" = 0 ]; then
  D=$(mktemp -d); chown postgres:postgres "$D"; PORT=55440
  runuser -u postgres -- $PGB/initdb -D "$D/data" -A trust >/dev/null 2>&1
  runuser -u postgres -- $PGB/pg_ctl -D "$D/data" -o "-p $PORT -k $D" -l "$D/log" -w start >/dev/null 2>&1
  P="psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
  $P -c "create database cc" postgres >/dev/null 2>&1
  cat > "$D/min.sql" <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create table auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated; grant select, insert, update, delete on storage.objects to authenticated;
SQL
  $P -d cc -f "$D/min.sql" >/dev/null 2>&1
  paso "SQL: schema.sql, 1.ª ejecución" bash -c "$P -d cc -f supabase/schema.sql 2>&1 | grep -v NOTICE; exit \${PIPESTATUS[0]}"
  paso "SQL: schema.sql, 2.ª ejecución (repetible)" bash -c "$P -d cc -f supabase/schema.sql 2>&1 | grep -v NOTICE; exit \${PIPESTATUS[0]}"
  paso "SQL: seguridad RLS (anon / usuario normal / administrador)" bash -c "$P -d cc -f tests/seguridad.sql 2>&1 | grep -E 'SEGURIDAD OK|ERROR' | tee /dev/stderr | grep -q 'SEGURIDAD OK'"
  runuser -u postgres -- $PGB/pg_ctl -D "$D/data" stop >/dev/null 2>&1; rm -rf "$D"
else echo "[OMITIDA]   Pruebas SQL (PostgreSQL 16 local o permisos no disponibles)"; SKIP=$((SKIP+3)); fi
echo; echo "RESUMEN: $PASS superadas · $FAIL fallan · $SKIP omitidas"
echo "NO cubierto por estas pruebas: Supabase real, Netlify real, supabase-js real, teléfonos reales, WhatsApp real (ver README §8)."
} 2>&1 | tee "$OUT"
grep -q "0 fallan" "$OUT"
