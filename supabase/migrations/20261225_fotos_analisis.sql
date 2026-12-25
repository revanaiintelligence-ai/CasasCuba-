-- Resultados del análisis de calidad de fotos (brillo, nitidez y huella visual), calculado en el panel.
alter table public.fotos add column if not exists analisis jsonb;
