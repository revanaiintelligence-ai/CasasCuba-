-- Originales sin marca de agua: bucket privado, solo administradores.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos-originales', 'fotos-originales', false, 26214400, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "originales solo admin" on storage.objects;
create policy "originales solo admin" on storage.objects
  for all to authenticated
  using (bucket_id = 'fotos-originales' and is_admin())
  with check (bucket_id = 'fotos-originales' and is_admin());
