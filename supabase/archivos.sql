-- DIACLASHOM · cubo de archivos para los documentos (Cajón desastre, material de clase, programaciones).
-- Pegar entero en el editor SQL del proyecto de Supabase de DIACLASHOM y ejecutar una sola vez.
-- Los archivos llegan ya cifrados desde el aparato: Supabase solo guarda bloques ilegibles.
-- Cada usuario solo puede leer y escribir en su propia carpeta (su id).

insert into storage.buckets (id, name, public, file_size_limit)
values ('archivos', 'archivos', false, 52428800)
on conflict (id) do nothing;

drop policy if exists archivos_leer on storage.objects;
create policy archivos_leer on storage.objects
  for select to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists archivos_subir on storage.objects;
create policy archivos_subir on storage.objects
  for insert to authenticated
  with check (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists archivos_cambiar on storage.objects;
create policy archivos_cambiar on storage.objects
  for update to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists archivos_borrar on storage.objects;
create policy archivos_borrar on storage.objects
  for delete to authenticated
  using (bucket_id = 'archivos' and (storage.foldername(name))[1] = (select auth.uid())::text);
