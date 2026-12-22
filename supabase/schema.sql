-- =====================================================================
-- CasasCuba – Catálogo Inmobiliario · Esquema de base de datos (Supabase)
--
-- CÓMO USARLO: Supabase → SQL Editor → New query → pegar TODO → Run.
-- Se puede volver a ejecutar sin romper datos existentes.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Administradores
--    Solo los usuarios listados aquí pueden escribir en el catálogo.
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- Sin políticas a propósito: nadie puede leer ni escribir "admins" por la API.
-- Se gestiona solo desde el SQL Editor (ver README).

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Representantes (cada propiedad tiene su propio WhatsApp)
-- ---------------------------------------------------------------------
create table if not exists public.representantes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  whatsapp text not null,
  activo boolean not null default true,
  orden int not null default 0,
  created_at timestamptz not null default now()
);

insert into public.representantes (nombre, whatsapp, orden)
select v.nombre, v.whatsapp, v.orden
from (values ('Rolando', '+53 55661906', 1), ('Yanela', '+53 50153709', 2)) as v(nombre, whatsapp, orden)
where not exists (select 1 from public.representantes);

-- ---------------------------------------------------------------------
-- 3. Propiedades
-- ---------------------------------------------------------------------
create sequence if not exists public.propiedades_ref_seq;

create table if not exists public.propiedades (
  id uuid primary key default gen_random_uuid(),
  referencia text not null unique,

  titulo text not null,
  tipo text not null check (tipo in ('casa','apartamento','penthouse','terreno','local','finca','otro')),
  operacion text not null check (operacion in ('venta','alquiler')),
  estado text not null default 'borrador'
    check (estado in ('borrador','pendiente','publicado','reservado','vendido','alquilado','retirado')),
  destacada boolean not null default false,

  provincia text,
  municipio text,
  zona text,
  direccion text,
  referencias_localizacion text,

  precio numeric(14,2) check (precio is null or precio >= 0),
  moneda text check (moneda is null or moneda in ('USD','EUR','MLC','CUP')),
  negociable boolean not null default false,
  condiciones_negociacion text,

  habitaciones int check (habitaciones is null or habitaciones >= 0),
  banos int check (banos is null or banos >= 0),
  superficie_construida numeric(10,2) check (superficie_construida is null or superficie_construida >= 0),
  superficie_terreno numeric(12,2) check (superficie_terreno is null or superficie_terreno >= 0),
  plantas int check (plantas is null or plantas >= 0),
  garaje boolean,
  terraza boolean,
  patio boolean,
  jardin boolean,
  piscina boolean,
  cisterna boolean,
  balcon boolean,
  portal boolean,
  placa_libre boolean,
  gimnasio boolean,
  patio_tierra boolean,
  azotea boolean,
  cuarto_servicio boolean,
  planta_electrica boolean,
  tanque_elevado boolean,
  calentador_solar boolean,
  aire_acondicionado boolean,
  ascensor boolean,
  seguridad_24h boolean,
  agua text,
  electricidad text,
  climatizacion text,
  mobiliario text,
  seguridad text,
  respaldo_energetico text,
  otras_caracteristicas text[] not null default '{}',

  descripcion text,
  caracteristicas_principales text,
  ventajas_ubicacion text,
  condiciones_particulares text,
  observaciones text,

  -- null = sin nivel asignado. Solo el administrador puede cambiarlo (RLS).
  verificacion smallint check (verificacion is null or verificacion between 1 and 4),

  representante_id uuid references public.representantes(id) on delete set null,
  whatsapp_override text,
  enlaces_fotos text[] not null default '{}',
  enlaces_videos text[] not null default '{}',

  publicada_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists propiedades_estado_idx on public.propiedades (estado, publicada_at desc);
create index if not exists propiedades_municipio_idx on public.propiedades (municipio);
create index if not exists propiedades_tipo_idx on public.propiedades (tipo);
create index if not exists propiedades_rep_idx on public.propiedades (representante_id);

create or replace function public.propiedades_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.referencia is null or btrim(new.referencia) = '' then
      new.referencia := 'CC-' || lpad(nextval('public.propiedades_ref_seq')::text, 4, '0');
    end if;
    new.created_at := now();
  else
    -- La referencia nunca cambia, aunque se edite el precio u otros datos.
    new.referencia := old.referencia;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  if new.estado in ('publicado','reservado','vendido','alquilado') and new.publicada_at is null then
    new.publicada_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists propiedades_before_write on public.propiedades;
create trigger propiedades_before_write
  before insert or update on public.propiedades
  for each row execute function public.propiedades_before_write();

-- ---------------------------------------------------------------------
-- 4. Fotografías (los archivos viven en Storage; aquí solo la ruta)
-- ---------------------------------------------------------------------
create table if not exists public.fotos (
  id uuid primary key default gen_random_uuid(),
  propiedad_id uuid not null references public.propiedades(id) on delete cascade,
  path text not null,
  thumb_path text,
  orden int not null default 0,
  principal boolean not null default false,
  alt text,
  created_at timestamptz not null default now()
);
create index if not exists fotos_propiedad_idx on public.fotos (propiedad_id, orden);
create unique index if not exists fotos_una_principal_idx on public.fotos (propiedad_id) where principal;

-- ---------------------------------------------------------------------
-- 5. Ubicaciones sugeridas y configuración
-- ---------------------------------------------------------------------
create table if not exists public.ubicaciones (
  id uuid primary key default gen_random_uuid(),
  provincia text not null,
  municipio text not null,
  zona text,
  created_at timestamptz not null default now()
);
create unique index if not exists ubicaciones_unica_idx
  on public.ubicaciones (lower(provincia), lower(municipio), lower(coalesce(zona, '')));

create table if not exists public.config (
  clave text primary key,
  valor jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.config (clave, valor)
values ('general', jsonb_build_object(
  'agencia_nombre', 'CasasCuba Real Estate',
  'eslogan', 'Propiedades verificadas. Gestión profesional.',
  'presentacion', 'CasasCuba Real Estate es una agencia inmobiliaria que publica propiedades en venta y alquiler con información revisada y atención directa por WhatsApp.',
  'email', '',
  'whatsapp_general', '',
  'mensaje_whatsapp', ''
))
on conflict (clave) do nothing;

-- Ubicaciones que tienen propiedades visibles en el catálogo (para los filtros públicos)
create or replace view public.ubicaciones_publicas
with (security_invoker = true) as
select distinct provincia, municipio, zona
from public.propiedades
where estado in ('publicado','reservado')
  and provincia is not null and municipio is not null;

-- ---------------------------------------------------------------------
-- 6. Seguridad a nivel de fila (RLS)
--    Visitantes (anon): solo LEEN propiedades publicadas/reservadas/vendidas/alquiladas.
--    Administradores: todo. Nadie más puede escribir.
-- ---------------------------------------------------------------------
alter table public.representantes enable row level security;
alter table public.propiedades    enable row level security;
alter table public.fotos          enable row level security;
alter table public.ubicaciones    enable row level security;
alter table public.config         enable row level security;

-- representantes
drop policy if exists "representantes lectura" on public.representantes;
create policy "representantes lectura" on public.representantes
  for select using (activo or public.is_admin());
drop policy if exists "representantes admin" on public.representantes;
create policy "representantes admin" on public.representantes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- propiedades
drop policy if exists "propiedades lectura publica" on public.propiedades;
create policy "propiedades lectura publica" on public.propiedades
  for select using (estado in ('publicado','reservado','vendido','alquilado'));
drop policy if exists "propiedades admin" on public.propiedades;
create policy "propiedades admin" on public.propiedades
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- fotos
drop policy if exists "fotos lectura publica" on public.fotos;
create policy "fotos lectura publica" on public.fotos
  for select using (
    exists (
      select 1 from public.propiedades p
      where p.id = fotos.propiedad_id
        and p.estado in ('publicado','reservado','vendido','alquilado')
    )
  );
drop policy if exists "fotos admin" on public.fotos;
create policy "fotos admin" on public.fotos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ubicaciones
drop policy if exists "ubicaciones lectura" on public.ubicaciones;
create policy "ubicaciones lectura" on public.ubicaciones for select using (true);
drop policy if exists "ubicaciones admin" on public.ubicaciones;
create policy "ubicaciones admin" on public.ubicaciones
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- config
drop policy if exists "config lectura" on public.config;
create policy "config lectura" on public.config for select using (true);
drop policy if exists "config admin" on public.config;
create policy "config admin" on public.config
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Permisos de tabla (RLS decide qué filas; estos GRANT solo abren la puerta)
grant usage on schema public to anon, authenticated;
grant select on public.representantes, public.propiedades, public.fotos,
                public.ubicaciones, public.config, public.ubicaciones_publicas
  to anon, authenticated;
grant insert, update, delete on public.representantes, public.propiedades, public.fotos,
                                public.ubicaciones, public.config
  to authenticated;
revoke all on public.admins from anon, authenticated;

-- ---------------------------------------------------------------------
-- 7. Almacenamiento de fotografías (bucket público de lectura, escritura solo admin)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fotos storage admin" on storage.objects;
create policy "fotos storage admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'fotos' and public.is_admin())
  with check (bucket_id = 'fotos' and public.is_admin());
-- La lectura pública de las imágenes la da el propio bucket "público".

-- =====================================================================
-- FASE 2 · Solicitudes de clientes y datos de mercado
-- (se puede ejecutar encima de la versión anterior sin perder datos)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 8. Solicitudes: publicar propiedad, quiero comprar, valoración, alertas, contacto
--    Los visitantes SOLO pueden crear solicitudes (sin leerlas ni modificarlas).
--    Solo pueden rellenar tipo, nombre, contacto, canal y datos (permiso por columnas).
-- ---------------------------------------------------------------------
create table if not exists public.solicitudes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('publicar','comprar','valoracion','alerta','contacto')),
  nombre text check (nombre is null or char_length(nombre) <= 120),
  contacto text not null check (char_length(btrim(contacto)) between 5 and 160),
  canal text not null default 'whatsapp' check (canal in ('whatsapp','telegram','email','telefono')),
  datos jsonb not null default '{}'::jsonb check (octet_length(datos::text) <= 4000),
  estado text not null default 'nueva' check (estado in ('nueva','atendida','descartada')),
  notas text check (notas is null or char_length(notas) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists solicitudes_estado_idx on public.solicitudes (estado, created_at desc);

alter table public.solicitudes enable row level security;

drop policy if exists "solicitudes crear" on public.solicitudes;
create policy "solicitudes crear" on public.solicitudes
  for insert to anon, authenticated
  with check (estado = 'nueva' and notas is null);

drop policy if exists "solicitudes admin" on public.solicitudes;
create policy "solicitudes admin" on public.solicitudes
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.solicitudes from anon, authenticated;
grant insert (tipo, nombre, contacto, canal, datos) on public.solicitudes to anon;
grant select, insert, update, delete on public.solicitudes to authenticated;

-- ---------------------------------------------------------------------
-- 9. Vistas públicas de resumen (solo cuentan propiedades visibles; sin datos personales)
-- ---------------------------------------------------------------------
create or replace view public.conteo_publico
with (security_invoker = true) as
select provincia, municipio, zona, tipo, operacion,
       count(*)::int as n,
       (count(*) filter (where publicada_at >= now() - interval '7 days'))::int as nuevas_7d
from public.propiedades
where estado in ('publicado','reservado')
group by provincia, municipio, zona, tipo, operacion;

-- Mediana de precios SOLICITADOS, por moneda y operación. Nunca se convierten monedas.
create or replace view public.mercado_provincia
with (security_invoker = true) as
select provincia, operacion, moneda,
       count(*)::int as n_precio,
       (percentile_cont(0.5) within group (order by precio))::numeric(14,2) as mediana,
       min(precio) as minimo, max(precio) as maximo
from public.propiedades
where estado in ('publicado','reservado') and precio is not null and moneda is not null and provincia is not null
group by provincia, operacion, moneda;

create or replace view public.mercado_municipio
with (security_invoker = true) as
select provincia, municipio, operacion, moneda,
       count(*)::int as n_precio,
       (percentile_cont(0.5) within group (order by precio))::numeric(14,2) as mediana,
       min(precio) as minimo, max(precio) as maximo
from public.propiedades
where estado in ('publicado','reservado') and precio is not null and moneda is not null
  and provincia is not null and municipio is not null
group by provincia, municipio, operacion, moneda;

grant select on public.conteo_publico, public.mercado_provincia, public.mercado_municipio to anon, authenticated;
