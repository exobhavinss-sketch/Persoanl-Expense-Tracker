-- 007_create_receipts.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Receipt files live in the private "receipts" Storage bucket (see 013).
-- This table stores metadata + extracted OCR data. storage_path must start
-- with the owning user's UUID folder to align with Storage RLS policies.

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_id uuid,
  storage_path text not null,
  original_filename text not null,
  mime_type text not null,
  file_size bigint not null,
  extraction_status text not null default 'pending',
  extracted_data jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint receipts_storage_path_format_chk
    check (
      char_length(storage_path) <= 512
      and split_part(storage_path, '/', 1) = user_id::text
      and storage_path not like '/%'
      and position('..' in storage_path) = 0
    ),
  constraint receipts_storage_path_key
    unique (storage_path),
  constraint receipts_original_filename_length_chk
    check (char_length(btrim(original_filename)) between 1 and 255),
  constraint receipts_mime_type_chk
    check (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'application/pdf')),
  constraint receipts_file_size_chk
    check (file_size > 0 and file_size <= 10485760),
  constraint receipts_extraction_status_chk
    check (extraction_status in ('pending', 'processing', 'completed', 'failed', 'confirmed')),
  constraint receipts_extracted_data_object_chk
    check (extracted_data is null or jsonb_typeof(extracted_data) = 'object'),

  -- Optional link to a transaction owned by the same user.
  constraint receipts_transaction_same_owner_fk
    foreign key (transaction_id, user_id)
    references public.transactions (id, user_id)
    on delete set null (transaction_id)
    on update restrict
);

comment on table public.receipts is
  'Private receipt/screenshot metadata. Files must be stored in the private receipts bucket under <user_id>/... paths.';
comment on column public.receipts.storage_path is
  'Object path inside the receipts bucket, always beginning with the owner user_id.';
comment on column public.receipts.extracted_data is
  'Sanitized OCR/extraction result as JSONB; never include raw sensitive credentials or OTPs.';

create trigger receipts_set_updated_at
before update on public.receipts
for each row
execute function public.set_updated_at();
