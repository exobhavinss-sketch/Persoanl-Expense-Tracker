-- 006_create_food_details.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- One-to-one extension of an expense transaction for food-specific metadata.

create table public.food_details (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  -- Invariant column: food details are valid only for expense transactions.
  transaction_type text not null default 'expense',
  food_category text not null,
  food_item text,
  restaurant_name text,
  food_type text,
  quantity numeric(8,2),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint food_details_food_category_chk
    check (food_category in (
      'breakfast', 'lunch', 'dinner', 'snacks', 'beverages',
      'fast_food', 'groceries', 'online_food', 'other'
    )),
  constraint food_details_food_type_chk
    check (food_type is null or food_type in (
      'homemade', 'restaurant', 'street_food', 'online_delivery', 'other'
    )),
  constraint food_details_quantity_chk
    check (quantity is null or quantity > 0),
  constraint food_details_food_item_length_chk
    check (food_item is null or char_length(food_item) <= 160),
  constraint food_details_restaurant_length_chk
    check (restaurant_name is null or char_length(restaurant_name) <= 160),
  constraint food_details_notes_length_chk
    check (notes is null or char_length(notes) <= 1000),
  constraint food_details_transaction_type_chk
    check (transaction_type = 'expense'),

  -- One food_details row per transaction (one-to-one).
  constraint food_details_transaction_id_key
    unique (transaction_id),

  -- Referenced transaction must be owned by the same user AND be an expense.
  constraint food_details_transaction_same_owner_expense_fk
    foreign key (transaction_id, user_id, transaction_type)
    references public.transactions (id, user_id, transaction_type)
    on delete cascade
    on update restrict
);

comment on table public.food_details is
  'Food metadata for an expense transaction. transaction_id is unique (1:1) and must reference an expense.';
comment on column public.food_details.transaction_type is
  'Always expense; exists to enforce an expense-transaction composite FK.';

create trigger food_details_set_updated_at
before update on public.food_details
for each row
execute function public.set_updated_at();
