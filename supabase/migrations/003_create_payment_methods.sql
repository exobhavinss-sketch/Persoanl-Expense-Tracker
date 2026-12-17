-- 003_create_payment_methods.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Stores payment instruments only. Never add card numbers, CVV, UPI PINs,
-- bank credentials, or provider passwords to this table.

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  payment_type text not null,
  provider text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint payment_methods_name_length_chk
    check (char_length(btrim(name)) between 1 and 80),
  constraint payment_methods_payment_type_chk
    check (payment_type in (
      'cash', 'upi', 'credit_card', 'debit_card', 'wallet', 'bank_transfer', 'other'
    )),
  constraint payment_methods_provider_length_chk
    check (provider is null or char_length(btrim(provider)) between 1 and 80),

  constraint payment_methods_id_user_key
    unique (id, user_id)
);

comment on table public.payment_methods is
  'Payment instruments (Cash, UPI apps, wallets, cards, bank transfer, other). No sensitive credentials.';

create unique index payment_methods_user_name_ci_idx
  on public.payment_methods (user_id, lower(name));

-- At most one default payment method per user.
create unique index payment_methods_one_default_per_user_idx
  on public.payment_methods (user_id)
  where is_default;

create trigger payment_methods_set_updated_at
before update on public.payment_methods
for each row
execute function public.set_updated_at();

-- Backfill default payment methods for users that already exist.
insert into public.payment_methods (user_id, name, payment_type, provider, is_default)
select u.id, d.name, d.payment_type, d.provider, d.is_default
from auth.users u
cross join (values
  ('Cash',          'cash',         null::text,       true),
  ('Google Pay',    'upi',          'google_pay',     false),
  ('Samsung Wallet','wallet',       'samsung_wallet', false),
  ('UPI',           'upi',          null::text,       false),
  ('Credit Card',   'credit_card',  null::text,       false),
  ('Debit Card',    'debit_card',   null::text,       false),
  ('Bank Transfer', 'bank_transfer',null::text,       false),
  ('Other',         'other',        null::text,       false)
) as d (name, payment_type, provider, is_default)
on conflict do nothing;

-- Provision new users: profile + default categories + default payment methods.
-- Created here (after all referenced tables exist) to keep migration order safe.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(new.raw_user_meta_data ->> 'name'), '')
    ),
    new.email,
    nullif(btrim(new.raw_user_meta_data ->> 'avatar_url'), '')
  )
  on conflict (id) do nothing;

  insert into public.categories
    (user_id, name, transaction_type, icon, color, is_food_category, is_default)
  select new.id, d.name, d.transaction_type, d.icon, d.color, d.is_food_category, true
  from (values
    ('Food',          'expense', 'utensils',            '#EF4444', true),
    ('Transportation','expense', 'car',                 '#3B82F6', false),
    ('Shopping',      'expense', 'shopping-bag',        '#8B5CF6', false),
    ('Education',     'expense', 'graduation-cap',      '#0EA5E9', false),
    ('Entertainment', 'expense', 'film',                '#F59E0B', false),
    ('Technology',    'expense', 'laptop',              '#6366F1', false),
    ('Healthcare',    'expense', 'heart-pulse',         '#EC4899', false),
    ('Bills',         'expense', 'receipt-text',        '#14B8A6', false),
    ('Groceries',     'expense', 'shopping-cart',       '#22C55E', true),
    ('Personal',      'expense', 'user',                '#A855F7', false),
    ('Other',         'expense', 'shapes',              '#64748B', false),
    ('Salary',        'income',  'briefcase',           '#16A34A', false),
    ('Freelancing',   'income',  'laptop',              '#0891B2', false),
    ('Business',      'income',  'building-2',          '#2563EB', false),
    ('Pocket Money',  'income',  'wallet',              '#D97706', false),
    ('Gifts',         'income',  'gift',                '#DB2777', false),
    ('Other Income',  'income',  'circle-dollar-sign',  '#64748B', false)
  ) as d (name, transaction_type, icon, color, is_food_category)
  on conflict do nothing;

  insert into public.payment_methods (user_id, name, payment_type, provider, is_default)
  select new.id, d.name, d.payment_type, d.provider, d.is_default
  from (values
    ('Cash',          'cash',         null::text,       true),
    ('Google Pay',    'upi',          'google_pay',     false),
    ('Samsung Wallet','wallet',       'samsung_wallet', false),
    ('UPI',           'upi',          null::text,       false),
    ('Credit Card',   'credit_card',  null::text,       false),
    ('Debit Card',    'debit_card',   null::text,       false),
    ('Bank Transfer', 'bank_transfer',null::text,       false),
    ('Other',         'other',        null::text,       false)
  ) as d (name, payment_type, provider, is_default)
  on conflict do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute function public.handle_new_user();

revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon, authenticated;
