-- Renders ilustrativos por criterio (comercial y familiar). Rutas en el bucket 'fotos'. Aditiva.
alter table public.propiedades
  add column if not exists render_comercial_path text,
  add column if not exists render_familiar_path text;
