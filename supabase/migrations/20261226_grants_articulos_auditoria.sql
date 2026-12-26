-- Permisos de tabla que faltaban (las reglas RLS siguen decidiendo qué filas se ven o cambian).
-- articulos: el público lee solo los publicados; el administrador gestiona todo (articulos_admin_write).
-- mcp_auditoria: el administrador registra y consulta sus cambios (reglas mcp_auditoria_admin_*).
grant select on public.articulos to anon;
grant select, insert, update, delete on public.articulos to authenticated;
grant insert, select on public.mcp_auditoria to authenticated;
