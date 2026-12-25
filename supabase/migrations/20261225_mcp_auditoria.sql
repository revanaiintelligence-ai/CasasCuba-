-- Registro de cambios hechos desde el servidor MCP (aditivo: no altera tablas existentes).
-- Solo administradores (is_admin()) pueden leer y escribir. Los anónimos no tienen acceso.
create table if not exists public.mcp_auditoria (
  id bigint generated always as identity primary key,
  creado_at timestamptz not null default now(),
  admin_user_id uuid not null default auth.uid(),
  herramienta text not null,
  referencia text,
  campo text,
  antes jsonb,
  despues jsonb,
  resultado text not null default 'ok' check (resultado in ('ok','error','cancelado'))
);

alter table public.mcp_auditoria enable row level security;

drop policy if exists mcp_auditoria_admin_select on public.mcp_auditoria;
create policy mcp_auditoria_admin_select on public.mcp_auditoria
  for select to authenticated using (public.is_admin());

drop policy if exists mcp_auditoria_admin_insert on public.mcp_auditoria;
create policy mcp_auditoria_admin_insert on public.mcp_auditoria
  for insert to authenticated with check (public.is_admin() and admin_user_id = auth.uid());

revoke all on public.mcp_auditoria from anon;
