-- Criterios comerciales y familiares de la propiedad (texto libre, opcional, solo para la gestión interna).
-- Aditiva: no modifica ni elimina columnas existentes.
alter table public.propiedades
  add column if not exists criterios_comerciales text,
  add column if not exists criterios_familiares text;
