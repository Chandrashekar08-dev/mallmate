-- MallMate Phase 2: Storage Buckets and Policies

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('floor-maps', 'floor-maps', true, 5242880, array['image/svg+xml']),
  ('parking-photos', 'parking-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- floor-maps: public read, admin write under <mall_id>/...
drop policy if exists "floor_maps_public_read" on storage.objects;
create policy "floor_maps_public_read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'floor-maps');

drop policy if exists "floor_maps_admin_insert" on storage.objects;
create policy "floor_maps_admin_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'floor-maps'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.has_mall_access(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "floor_maps_admin_update" on storage.objects;
create policy "floor_maps_admin_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'floor-maps'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.has_mall_access(((storage.foldername(name))[1])::uuid)
  );

drop policy if exists "floor_maps_admin_delete" on storage.objects;
create policy "floor_maps_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'floor-maps'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.has_mall_access(((storage.foldername(name))[1])::uuid)
  );

-- parking-photos: private, owner-only under <user_id>/...
drop policy if exists "parking_photos_owner_select" on storage.objects;
create policy "parking_photos_owner_select" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "parking_photos_owner_insert" on storage.objects;
create policy "parking_photos_owner_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "parking_photos_owner_update" on storage.objects;
create policy "parking_photos_owner_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "parking_photos_owner_delete" on storage.objects;
create policy "parking_photos_owner_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'parking-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
