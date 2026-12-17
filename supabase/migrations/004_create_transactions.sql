-- 004_create_transactions.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Single source of truth for income and expenses. Composite foreign keys
-- enforce same-owner references and category/type consistency.

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12,2) not null,
  transaction_type text not null,
  category_id uuid,
  spending_type text,
  payment_method_id uuid,
  merchant_name text,
  description text,
  transaction_date date not null default current_date,
  transaction_time time without time zone,
  source text not null default 'manual',
  transaction_reference text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint transactions_amount_positive_chk
    check (amount > 0),
  constraint transactions_type_chk
    check (transaction_type in ('income', 'expense')),
  -- Income must never carry a needs/wants classification.
  -- Expenses must be need, want, or unclassified.
  constraint transactions_spending_type_chk
    check (
      (transaction_type = 'income' and spending_type is null)
      or (transaction_type = 'expense' and spending_type in ('need', 'want', 'unclassified'))
    ),
  constraint transactions_source_chk
    check (source in ('manual', 'screenshot', 'notification', 'recurring')),
  constraint transactions_date_range_chk
    check (transaction_date between date '2000-01-01' and date '2100-12-31'),
  constraint transactions_reference_length_chk
    check (transaction_reference is null
      or char_length(btrim(transaction_reference)) between 1 and 128),
  constraint transactions_merchant_length_chk
    check (merchant_name is null or char_length(merchant_name) <= 120),
  constraint transactions_description_length_chk
    check (description is null or char_length(description) <= 500),
  constraint transactions_notes_length_chk
    check (notes is null or char_length(notes) <= 2000),

  -- Target keys for composite ownership foreign keys.
  constraint transactions_id_user_key
    unique (id, user_id),
  constraint transactions_id_user_type_key
    unique (id, user_id, transaction_type),

  -- Category must belong to the same user AND have the same transaction_type.
  -- MATCH SIMPLE: when category_id is null the constraint is not evaluated.
  constraint transactions_category_same_owner_type_fk
    foreign key (category_id, user_id, transaction_type)
    references public.categories (id, user_id, transaction_type)
    on delete set null (category_id)
    on update restrict,

  -- Payment method must belong to the same user.
  constraint transactions_payment_method_same_owner_fk
    foreign key (payment_method_id, user_id)
    references public.payment_methods (id, user_id)
    on delete set null (payment_method_id)
    on update restrict
);

comment on table public.transactions is
  'Income and expense ledger. Amounts are positive; direction is transaction_type.';
comment on column public.transactions.amount is
  'Positive amount in the profile currency. Use transaction_type for income vs expense.';
comment on column public.transactions.spending_type is
  'NULL for income; need/want/unclassified for expenses.';
comment on column public.transactions.transaction_reference is
  'Optional UPI/bank reference; not guaranteed unique and not enforced unique.';

create trigger transactions_set_updated_at
before update on public.transactions
for each row
execute function public.set_updated_at();
