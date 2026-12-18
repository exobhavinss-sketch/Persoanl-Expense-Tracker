-- 016_confirm_receipt_transaction.sql
-- PROPOSED MIGRATION ONLY — review before applying manually in Supabase SQL Editor.
-- Phase 10.7: Atomic receipt transaction confirmation RPC.
--   1. Verifies existing transactions, receipts, categories, and payment_methods invariants.
--   2. Creates a SECURITY INVOKER function public.confirm_receipt_transaction(...)
--      that validates auth.uid(), receipt ownership, unlinked status (via FOR UPDATE),
--      category/payment ownership, inserts the transaction, and links the receipt atomically
--      inside a single PostgreSQL transaction.
--   3. Restricts EXECUTE strictly to authenticated users.

-- ---------------------------------------------------------------------------
-- 1. Preflight integrity checks (non-destructive verification of 004 & 007 invariants)
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute a1 on a1.attrelid = c.conrelid and a1.attnum = c.conkey[1]
    join pg_attribute a2 on a2.attrelid = c.conrelid and a2.attnum = c.conkey[2]
    join pg_attribute r1 on r1.attrelid = c.confrelid and r1.attnum = c.confkey[1]
    join pg_attribute r2 on r2.attrelid = c.confrelid and r2.attnum = c.confkey[2]
    where c.conrelid = 'public.receipts'::regclass
      and c.contype = 'f'
      and c.confrelid = 'public.transactions'::regclass
      and c.conname = 'receipts_transaction_same_owner_fk'
      and array_length(c.conkey, 1) = 2
      and a1.attname = 'transaction_id' and r1.attname = 'id'
      and a2.attname = 'user_id'        and r2.attname = 'user_id'
  ) then
    raise exception 'Expected composite foreign key receipts_transaction_same_owner_fk on public.receipts is missing';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Atomic SECURITY INVOKER RPC: confirm_receipt_transaction
-- ---------------------------------------------------------------------------
create or replace function public.confirm_receipt_transaction(
  p_receipt_id uuid,
  p_transaction_type text,
  p_merchant_name text,
  p_amount numeric,
  p_transaction_date date,
  p_transaction_time time without time zone,
  p_category_id uuid,
  p_payment_method_id uuid,
  p_spending_type text,
  p_transaction_reference text,
  p_notes text,
  p_extracted_data jsonb default null
)
returns table (
  transaction_id uuid,
  receipt_id uuid
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_receipt record;
  v_tx_id uuid;
  v_merchant text := nullif(btrim(p_merchant_name), '');
  v_reference text := nullif(btrim(p_transaction_reference), '');
  v_notes text := nullif(btrim(p_notes), '');
  v_spending_type text := nullif(btrim(p_spending_type), '');
begin
  if v_user_id is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;

  if p_receipt_id is null then
    raise exception 'Receipt identifier is required.' using errcode = '22023';
  end if;

  if p_transaction_type is null or p_transaction_type not in ('expense', 'income') then
    raise exception 'Transaction type must be expense or income.' using errcode = '23514';
  end if;

  if v_merchant is null or char_length(v_merchant) > 120 then
    raise exception 'Merchant name is required and must be 120 characters or fewer.' using errcode = '23514';
  end if;

  if p_amount is null or p_amount <= 0 or p_amount > 9999999999.99 or p_amount <> round(p_amount, 2) then
    raise exception 'Amount must be greater than zero with at most 2 decimal places.' using errcode = '23514';
  end if;

  if p_transaction_date is null or p_transaction_date < date '2000-01-01' or p_transaction_date > date '2100-12-31' then
    raise exception 'Transaction date must be between 2000-01-01 and 2100-12-31.' using errcode = '23514';
  end if;

  if p_transaction_type = 'expense' then
    if v_spending_type is null or v_spending_type not in ('need', 'want') then
      raise exception 'Spending type must be need or want for an expense.' using errcode = '23514';
    end if;
  else
    if v_spending_type is not null then
      raise exception 'Income transactions must not include a spending type.' using errcode = '23514';
    end if;
  end if;

  if v_reference is not null and char_length(v_reference) > 128 then
    raise exception 'Transaction reference must be 128 characters or fewer.' using errcode = '23514';
  end if;

  if v_notes is not null and char_length(v_notes) > 2000 then
    raise exception 'Notes must be 2000 characters or fewer.' using errcode = '23514';
  end if;

  if p_extracted_data is not null and jsonb_typeof(p_extracted_data) <> 'object' then
    raise exception 'Extracted data summary must be a JSON object.' using errcode = '23514';
  end if;

  -- Lock the receipt row to prevent concurrent double confirmation or cross-user access.
  select r.id, r.user_id, r.transaction_id, r.extraction_status
    into v_receipt
  from public.receipts r
  where r.id = p_receipt_id
    and r.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Receipt not found or access denied.' using errcode = 'P0002';
  end if;

  if v_receipt.transaction_id is not null or v_receipt.extraction_status = 'confirmed' then
    raise exception 'Receipt is already linked to a transaction.' using errcode = '23505';
  end if;

  -- Verify category ownership and transaction_type alignment.
  if p_category_id is null or not exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and c.user_id = v_user_id
      and c.transaction_type = p_transaction_type
  ) then
    raise exception 'Selected category is invalid for this transaction type.' using errcode = '23503';
  end if;

  -- Verify payment method ownership.
  if p_payment_method_id is null or not exists (
    select 1
    from public.payment_methods pm
    where pm.id = p_payment_method_id
      and pm.user_id = v_user_id
  ) then
    raise exception 'Selected payment method is unavailable.' using errcode = '23503';
  end if;

  -- Insert transaction inside the same PostgreSQL transaction.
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
    notes,
    transaction_reference,
    source
  )
  values (
    v_user_id,
    p_amount,
    p_transaction_type,
    p_category_id,
    p_payment_method_id,
    case when p_transaction_type = 'expense' then v_spending_type else null end,
    p_transaction_date,
    p_transaction_time,
    v_merchant,
    v_notes,
    v_reference,
    'screenshot'
  )
  returning id into v_tx_id;

  -- Link the receipt and mark confirmed atomically.
  update public.receipts as r
  set
    transaction_id = v_tx_id,
    extraction_status = 'confirmed',
    extracted_data = coalesce(p_extracted_data, r.extracted_data)
  where r.id = v_receipt.id
    and r.user_id = v_user_id
    and r.transaction_id is null;

  if not found then
    raise exception 'Unable to link receipt to transaction.' using errcode = '23505';
  end if;

  transaction_id := v_tx_id;
  receipt_id := v_receipt.id;
  return next;
end
$$;

comment on function public.confirm_receipt_transaction(
  uuid, text, text, numeric, date, time without time zone, uuid, uuid, text, text, text, jsonb
) is 'Atomically inserts a scanned transaction and links it to an owner-verified unlinked receipt row (SECURITY INVOKER).';

-- Restrict execution strictly to signed-in users.
revoke all on function public.confirm_receipt_transaction(
  uuid, text, text, numeric, date, time without time zone, uuid, uuid, text, text, text, jsonb
) from public, anon, service_role;

grant execute on function public.confirm_receipt_transaction(
  uuid, text, text, numeric, date, time without time zone, uuid, uuid, text, text, text, jsonb
) to authenticated;
