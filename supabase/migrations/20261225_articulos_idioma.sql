-- Idioma y descripción para buscadores de los artículos (aditivo).
alter table public.articulos add column if not exists idioma text not null default 'es' check (idioma in ('es','en'));
alter table public.articulos add column if not exists meta_descripcion text not null default '';
