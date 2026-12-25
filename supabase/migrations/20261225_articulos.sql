-- Artículos del blog guardados en base de datos (fase A). Aditivo: no altera tablas existentes.
-- Lectura pública solo de artículos publicados; escritura solo con is_admin().
create table if not exists public.articulos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,120}$'),
  titulo text not null check (length(titulo) between 3 and 200),
  entradilla text not null default '',
  portada_path text,
  portada_alt text not null default '',
  -- Lista de bloques: [{ "texto": "...", "imagen_path": null, "imagen_alt": "", "pie": "" }]
  cuerpo jsonb not null default '[]'::jsonb,
  estado text not null default 'borrador' check (estado in ('borrador','publicado','retirado')),
  publicado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.articulos enable row level security;

drop policy if exists articulos_publico_select on public.articulos;
create policy articulos_publico_select on public.articulos
  for select to anon, authenticated using (estado = 'publicado' or public.is_admin());

drop policy if exists articulos_admin_write on public.articulos;
create policy articulos_admin_write on public.articulos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
