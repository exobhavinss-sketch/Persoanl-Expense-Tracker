-- 002_create_categories.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Default categories are seeded per user (never shared/global rows), so every
-- category row has an owning user_id enforced by composite foreign keys and RLS.

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  transaction_type text not null,
  parent_category_id uuid,
  icon text,
  color text,
  is_food_category boolean not null default false,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint categories_name_length_chk
    check (char_length(btrim(name)) between 1 and 60),
  constraint categories_transaction_type_chk
    check (transaction_type in ('income', 'expense')),
  constraint categories_color_format_chk
    check (color is null or color ~ '^#[0-9A-Fa-f]{6}$'),

  -- Composite key used by child tables to guarantee the same owner and type.
  constraint categories_id_user_type_key
    unique (id, user_id, transaction_type),

  -- A parent category must belong to the same user and the same transaction type.
  constraint categories_parent_same_owner_type_fk
    foreign key (parent_category_id, user_id, transaction_type)
    references public.categories (id, user_id, transaction_type)
    on delete set null (parent_category_id)
    on update restrict
);

comment on table public.categories is
  'User-owned income and expense categories. is_default marks categories seeded for each user.';

create unique index categories_user_type_name_ci_idx
  on public.categories (user_id, transaction_type, lower(name));

create trigger categories_set_updated_at
before update on public.categories
for each row
execute function public.set_updated_at();

-- Backfill default categories for users that already exist.
insert into public.categories
  (user_id, name, transaction_type, icon, color, is_food_category, is_default)
select
  u.id, d.name, d.transaction_type, d.icon, d.color, d.is_food_category, true
from auth.users u
cross join (values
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
