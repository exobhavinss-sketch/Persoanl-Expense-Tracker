-- 013_create_storage_policies.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Creates a PRIVATE receipts bucket and owner-folder Storage policies.
-- Object path convention: <user_id>/<filename>
-- Storage keeps its own RLS on storage.objects; we only add policies here.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  10485760, -- 10 MB
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Owners can read only objects inside their own folder in the receipts bucket.
create policy receipts_storage_select_own
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- Owners can upload only into their own folder.
create policy receipts_storage_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- Owners can update/overwrite only their own objects (needed for upsert).
create policy receipts_storage_update_own
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- Owners can delete only their own objects.
create policy receipts_storage_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
