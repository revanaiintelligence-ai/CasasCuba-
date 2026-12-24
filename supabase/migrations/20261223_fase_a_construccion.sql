-- Fase A · Clasificación y construcción de la propiedad.
-- Solo añade columnas opcionales y amplía la lista de tipos. No borra ni modifica registros existentes.

-- 1) Amplía la lista de tipos (se conservan los 7 anteriores).
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.propiedades'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%tipo%' AND pg_get_constraintdef(oid) ILIKE '%apartamento%'
  LOOP
    EXECUTE format('ALTER TABLE public.propiedades DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.propiedades ADD CONSTRAINT propiedades_tipo_check CHECK (tipo = ANY (ARRAY[
  'casa','casa_semi','biplanta','apartamento','penthouse','duplex','villa','mansion','edificio',
  'terreno','local','oficina','hostal','finca','otro']));

-- 2) Columnas nuevas, todas opcionales.
ALTER TABLE public.propiedades
  ADD COLUMN IF NOT EXISTS anio_construccion integer CHECK (anio_construccion IS NULL OR (anio_construccion BETWEEN 1500 AND 2100)),
  ADD COLUMN IF NOT EXISTS anio_construccion_tipo text CHECK (anio_construccion_tipo IS NULL OR anio_construccion_tipo IN ('exacto','aproximado','desconocido')),
  ADD COLUMN IF NOT EXISTS anio_remodelacion integer CHECK (anio_remodelacion IS NULL OR (anio_remodelacion BETWEEN 1500 AND 2100)),
  ADD COLUMN IF NOT EXISTS biplanta_nivel text CHECK (biplanta_nivel IS NULL OR biplanta_nivel IN ('bajos','altos','completa')),
  ADD COLUMN IF NOT EXISTS estilo_arquitectonico text,
  ADD COLUMN IF NOT EXISTS calidad_constructiva text CHECK (calidad_constructiva IS NULL OR calidad_constructiva IN ('estandar','media','alta','premium')),
  ADD COLUMN IF NOT EXISTS estado_conservacion text,
  ADD COLUMN IF NOT EXISTS destino_edificio text CHECK (destino_edificio IS NULL OR destino_edificio IN ('residencial','no_residencial','mixto','oficinas','comercial','industrial','alojamiento','otro')),
  ADD COLUMN IF NOT EXISTS unidades_edificio integer CHECK (unidades_edificio IS NULL OR unidades_edificio >= 0);
