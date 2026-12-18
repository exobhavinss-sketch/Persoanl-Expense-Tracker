-- 015_enhance_food_details.sql
-- PROPOSED MIGRATION ONLY — review before applying to Supabase Cloud.
-- Forward-only, non-destructive enhancement for Phase 9 (Food & Dining):
--   1. Verifies existing 1:1 unique key and ON DELETE CASCADE FK integrity on food_details.
--   2. Adds independent meal_type tracking column, CHECK constraint, and index.
--   3. Expands food_details.food_category CHECK constraint to all 12 food categories.
--   4. Adds SECURITY INVOKER atomic RPCs (create_food_expense, update_food_expense)
--      with explicit ownership, food-category, and input validations while reusing
--      existing Food / Groceries categories and preserving all existing data & RLS.

-- ---------------------------------------------------------------------------
-- 1. Preflight integrity checks (non-destructive verification of 006 invariants)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute a
      on a.attrelid = c.conrelid
     and a.attnum = any(c.conkey)
    where c.conrelid = 'public.food_details'::regclass
      and c.contype = 'u'
      and c.conname = 'food_details_transaction_id_key'
      and a.attname = 'transaction_id'
      and array_length(c.conkey, 1) = 1
  ) then
    raise exception 'Expected unique constraint food_details_transaction_id_key on public.food_details(transaction_id) is missing';
  end if;

  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute a1 on a1.attrelid = c.conrelid  and a1.attnum = c.conkey[1]
    join pg_attribute a2 on a2.attrelid = c.conrelid  and a2.attnum = c.conkey[2]
    join pg_attribute a3 on a3.attrelid = c.conrelid  and a3.attnum = c.conkey[3]
    join pg_attribute r1 on r1.attrelid = c.confrelid and r1.attnum = c.confkey[1]
    join pg_attribute r2 on r2.attrelid = c.confrelid and r2.attnum = c.confkey[2]
    join pg_attribute r3 on r3.attrelid = c.confrelid and r3.attnum = c.confkey[3]
    where c.conrelid = 'public.food_details'::regclass
      and c.contype = 'f'
      and c.confrelid = 'public.transactions'::regclass
      and c.confdeltype = 'c'
      and array_length(c.conkey, 1) = 3
      and array_length(c.confkey, 1) = 3
      and a1.attname = 'transaction_id'   and r1.attname = 'id'
      and a2.attname = 'user_id'          and r2.attname = 'user_id'
      and a3.attname = 'transaction_type' and r3.attname = 'transaction_type'
  ) then
    raise exception 'Expected composite ON DELETE CASCADE foreign key (transaction_id, user_id, transaction_type) on public.food_details referencing public.transactions(id, user_id, transaction_type) is missing';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Add meal_type column & update food_category constraint cleanly
-- ---------------------------------------------------------------------------
alter table public.food_details
  add column if not exists meal_type text;

comment on column public.food_details.meal_type is
  'Independent meal classification: breakfast, lunch, dinner, snacks, beverages, other; NULL allowed for legacy rows.';

alter table public.food_details
  drop constraint if exists food_details_meal_type_chk;

alter table public.food_details
  add constraint food_details_meal_type_chk
  check (
    meal_type is null
    or meal_type in ('breakfast', 'lunch', 'dinner', 'snacks', 'beverages', 'other')
  );

alter table public.food_details
  drop constraint if exists food_details_food_category_chk;

alter table public.food_details
  add constraint food_details_food_category_chk
  check (
    food_category in (
      'breakfast', 'lunch', 'dinner', 'snacks', 'beverages',
      'fast_food', 'restaurants', 'groceries', 'online_food',
      'street_food', 'desserts', 'other'
    )
  );

create index if not exists food_details_user_meal_idx
  on public.food_details (user_id, meal_type)
  where meal_type is not null;

-- ---------------------------------------------------------------------------
-- 3. Atomic SECURITY INVOKER RPC: create_food_expense
-- ---------------------------------------------------------------------------
create or replace function public.create_food_expense(
  p_amount numeric,
  p_category_id uuid,
  p_payment_method_id uuid,
  p_spending_type text,
  p_transaction_date date,
  p_transaction_time time without time zone,
  p_merchant_name text,
  p_description text,
  p_tx_notes text,
  p_food_category text,
  p_meal_type text,
  p_food_type text,
  p_food_item text,
  p_restaurant_name text,
  p_quantity numeric,
  p_food_notes text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_tx_id uuid;
  v_merchant text := nullif(btrim(p_merchant_name), '');
  v_description text := nullif(btrim(p_description), '');
  v_tx_notes text := nullif(btrim(p_tx_notes), '');
  v_food_item text := nullif(btrim(p_food_item), '');
  v_restaurant text := nullif(btrim(p_restaurant_name), '');
  v_food_notes text := nullif(btrim(p_food_notes), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 9999999999.99 or p_amount <> round(p_amount, 2) then
    raise exception 'Amount must be greater than zero with at most 2 decimal places.' using errcode = '23514';
  end if;

  if p_spending_type is null or p_spending_type not in ('need', 'want') then
    raise exception 'Spending type must be need or want.' using errcode = '23514';
  end if;

  if p_transaction_date is null or p_transaction_date < date '2000-01-01' or p_transaction_date > date '2100-12-31' then
    raise exception 'Transaction date must be between 2000-01-01 and 2100-12-31.' using errcode = '23514';
  end if;

  if p_food_category is null or p_food_category not in (
    'breakfast', 'lunch', 'dinner', 'snacks', 'beverages',
    'fast_food', 'restaurants', 'groceries', 'online_food',
    'street_food', 'desserts', 'other'
  ) then
    raise exception 'Invalid food category.' using errcode = '23514';
  end if;

  if p_meal_type is null or p_meal_type not in (
    'breakfast', 'lunch', 'dinner', 'snacks', 'beverages', 'other'
  ) then
    raise exception 'Invalid meal type.' using errcode = '23514';
  end if;

  if p_food_type is not null and p_food_type not in (
    'homemade', 'restaurant', 'street_food', 'online_delivery', 'other'
  ) then
    raise exception 'Invalid food type.' using errcode = '23514';
  end if;

  if p_quantity is not null and (p_quantity <= 0 or p_quantity > 999999.99 or p_quantity <> round(p_quantity, 2)) then
    raise exception 'Quantity must be greater than zero.' using errcode = '23514';
  end if;

  if p_category_id is null or not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and c.user_id = v_user_id
      and c.transaction_type = 'expense'
      and (
        c.is_food_category = true
        or lower(btrim(c.name)) in ('food', 'groceries')
      )
  ) then
    raise exception 'Selected category must belong to the authenticated user and be a valid food expense category.'
      using errcode = '23503';
  end if;

  -- System default payment methods are seeded per user (user_id = auth.uid()),
  -- matching transactions_payment_method_same_owner_fk.
  if p_payment_method_id is not null and not exists (
    select 1
    from public.payment_methods pm
    where pm.id = p_payment_method_id
      and pm.user_id = v_user_id
  ) then
    raise exception 'Selected payment method does not belong to the authenticated user.'
      using errcode = '23503';
  end if;

  insert into public.transactions (
    user_id,
    amount,
    transaction_type,
    category_id,
    payment_method_id,
    spending_type,
    transaction_date,
    transaction_time,
    merchant_name,
    description,
    notes,
    source
  )
  values (
    v_user_id,
    p_amount,
    'expense',
    p_category_id,
    p_payment_method_id,
    p_spending_type,
    p_transaction_date,
    p_transaction_time,
    v_merchant,
    v_description,
    v_tx_notes,
    'manual'
  )
  returning id into v_tx_id;

  insert into public.food_details (
    user_id,
    transaction_id,
    transaction_type,
    food_category,
    meal_type,
    food_type,
    food_item,
    restaurant_name,
    quantity,
    notes
  )
  values (
    v_user_id,
    v_tx_id,
    'expense',
    p_food_category,
    p_meal_type,
    p_food_type,
    v_food_item,
    v_restaurant,
    p_quantity,
    v_food_notes
  );

  return v_tx_id;
end;
$$;

revoke all on function public.create_food_expense(
  numeric, uuid, uuid, text, date, time without time zone, text, text, text,
  text, text, text, text, text, numeric, text
) from public, anon;

grant execute on function public.create_food_expense(
  numeric, uuid, uuid, text, date, time without time zone, text, text, text,
  text, text, text, text, text, numeric, text
) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Atomic SECURITY INVOKER RPC: update_food_expense
-- ---------------------------------------------------------------------------
create or replace function public.update_food_expense(
  p_transaction_id uuid,
  p_amount numeric,
  p_category_id uuid,
  p_payment_method_id uuid,
  p_spending_type text,
  p_transaction_date date,
  p_transaction_time time without time zone,
  p_merchant_name text,
  p_description text,
  p_tx_notes text,
  p_food_category text,
  p_meal_type text,
  p_food_type text,
  p_food_item text,
  p_restaurant_name text,
  p_quantity numeric,
  p_food_notes text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_updated_id uuid;
  v_merchant text := nullif(btrim(p_merchant_name), '');
  v_description text := nullif(btrim(p_description), '');
  v_tx_notes text := nullif(btrim(p_tx_notes), '');
  v_food_item text := nullif(btrim(p_food_item), '');
  v_restaurant text := nullif(btrim(p_restaurant_name), '');
  v_food_notes text := nullif(btrim(p_food_notes), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_transaction_id is null then
    raise exception 'Transaction ID is required.' using errcode = '22004';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 9999999999.99 or p_amount <> round(p_amount, 2) then
    raise exception 'Amount must be greater than zero with at most 2 decimal places.' using errcode = '23514';
  end if;

  if p_spending_type is null or p_spending_type not in ('need', 'want') then
    raise exception 'Spending type must be need or want.' using errcode = '23514';
  end if;

  if p_transaction_date is null or p_transaction_date < date '2000-01-01' or p_transaction_date > date '2100-12-31' then
    raise exception 'Transaction date must be between 2000-01-01 and 2100-12-31.' using errcode = '23514';
  end if;

  if p_food_category is null or p_food_category not in (
    'breakfast', 'lunch', 'dinner', 'snacks', 'beverages',
    'fast_food', 'restaurants', 'groceries', 'online_food',
    'street_food', 'desserts', 'other'
  ) then
    raise exception 'Invalid food category.' using errcode = '23514';
  end if;

  if p_meal_type is null or p_meal_type not in (
    'breakfast', 'lunch', 'dinner', 'snacks', 'beverages', 'other'
  ) then
    raise exception 'Invalid meal type.' using errcode = '23514';
  end if;

  if p_food_type is not null and p_food_type not in (
    'homemade', 'restaurant', 'street_food', 'online_delivery', 'other'
  ) then
    raise exception 'Invalid food type.' using errcode = '23514';
  end if;

  if p_quantity is not null and (p_quantity <= 0 or p_quantity > 999999.99 or p_quantity <> round(p_quantity, 2)) then
    raise exception 'Quantity must be greater than zero.' using errcode = '23514';
  end if;

  if p_category_id is null or not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and c.user_id = v_user_id
      and c.transaction_type = 'expense'
      and (
        c.is_food_category = true
        or lower(btrim(c.name)) in ('food', 'groceries')
      )
  ) then
    raise exception 'Selected category must belong to the authenticated user and be a valid food expense category.'
      using errcode = '23503';
  end if;

  if p_payment_method_id is not null and not exists (
    select 1
    from public.payment_methods pm
    where pm.id = p_payment_method_id
      and pm.user_id = v_user_id
  ) then
    raise exception 'Selected payment method does not belong to the authenticated user.'
      using errcode = '23503';
  end if;

  update public.transactions
  set
    amount = p_amount,
    category_id = p_category_id,
    payment_method_id = p_payment_method_id,
    spending_type = p_spending_type,
    transaction_date = p_transaction_date,
    transaction_time = p_transaction_time,
    merchant_name = v_merchant,
    description = v_description,
    notes = v_tx_notes
  where id = p_transaction_id
    and user_id = v_user_id
    and transaction_type = 'expense'
  returning id into v_updated_id;

  if v_updated_id is null then
    raise exception 'Food transaction not found or access denied.' using errcode = 'P0002';
  end if;

  insert into public.food_details (
    user_id,
    transaction_id,
    transaction_type,
    food_category,
    meal_type,
    food_type,
    food_item,
    restaurant_name,
    quantity,
    notes
  )
  values (
    v_user_id,
    v_updated_id,
    'expense',
    p_food_category,
    p_meal_type,
    p_food_type,
    v_food_item,
    v_restaurant,
    p_quantity,
    v_food_notes
  )
  on conflict (transaction_id) do update
  set
    food_category = excluded.food_category,
    meal_type = excluded.meal_type,
    food_type = excluded.food_type,
    food_item = excluded.food_item,
    restaurant_name = excluded.restaurant_name,
    quantity = excluded.quantity,
    notes = excluded.notes;

  return v_updated_id;
end;
$$;

revoke all on function public.update_food_expense(
  uuid, numeric, uuid, uuid, text, date, time without time zone, text, text, text,
  text, text, text, text, text, numeric, text
) from public, anon;

grant execute on function public.update_food_expense(
  uuid, numeric, uuid, uuid, text, date, time without time zone, text, text, text,
  text, text, text, text, text, numeric, text
) to authenticated, service_role;
