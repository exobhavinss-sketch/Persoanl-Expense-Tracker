-- 001_create_profiles.sql
-- PROPOSED MIGRATION ONLY — review before applying. Do not execute as part of design phase.
-- Requires PostgreSQL 15+ (Supabase).

-- Shared updated_at trigger helper.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public;
revoke all on function public.set_updated_at() from anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  avatar_url text,
  currency text not null default 'INR',
  timezone text not null default 'Asia/Kolkata',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_currency_format_chk
    check (currency ~ '^[A-Z]{3}$'),
  constraint profiles_timezone_not_blank_chk
    check (char_length(btrim(timezone)) between 1 and 64),
  constraint profiles_full_name_length_chk
    check (full_name is null or char_length(full_name) <= 120),
  constraint profiles_email_length_chk
    check (email is null or char_length(email) <= 320)
);

comment on table public.profiles is
  'One row per authenticated user. id references auth.users and is deleted with the auth user.';

create trigger profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

-- Backfill profiles for users that already exist before this migration.
insert into public.profiles (id, full_name, email, avatar_url)
select
  u.id,
  coalesce(
    nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(u.raw_user_meta_data ->> 'name'), '')
  ),
  u.email,
  nullif(btrim(u.raw_user_meta_data ->> 'avatar_url'), '')
from auth.users u
on conflict (id) do nothing;
