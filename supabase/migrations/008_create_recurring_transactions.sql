-- 008_create_recurring_transactions.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Templates for repeating income/expenses. Generated transactions link back
-- via transactions.recurring_transaction_id (added below, avoiding circular
-- declaration order). Duplicate generation is prevented by a partial unique
-- index in 010_create_indexes.sql on (recurring_transaction_id, transaction_date).

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12,2) not null,
  transaction_type text not null,
  category_id uuid,
  payment_method_id uuid,
  spending_type text,
  description text,
  frequency text not null,
  start_date date not null default current_date,
  end_date date,
  next_occurrence date not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint recurring_amount_positive_chk
    check (amount > 0),
  constraint recurring_type_chk
    check (transaction_type in ('income', 'expense')),
  constraint recurring_spending_type_chk
    check (
      (transaction_type = 'income' and spending_type is null)
      or (transaction_type = 'expense' and spending_type in ('need', 'want', 'unclassified'))
    ),
  constraint recurring_frequency_chk
    check (frequency in ('daily', 'weekly', 'monthly', 'yearly')),
  constraint recurring_dates_chk
    check (
      start_date between date '2000-01-01' and date '2100-12-31'
      and next_occurrence >= start_date
      and next_occurrence <= date '2100-12-31'
      and (end_date is null or (end_date >= start_date and end_date <= date '2100-12-31'))
    ),
  constraint recurring_description_length_chk
    check (description is null or char_length(description) <= 500),

  -- Target keys for composite ownership links.
  constraint recurring_id_user_key
    unique (id, user_id),

  constraint recurring_category_same_owner_type_fk
    foreign key (category_id, user_id, transaction_type)
    references public.categories (id, user_id, transaction_type)
    on delete restrict
    on update restrict,

  constraint recurring_payment_method_same_owner_fk
    foreign key (payment_method_id, user_id)
    references public.payment_methods (id, user_id)
    on delete set null (payment_method_id)
    on update restrict
);

comment on table public.recurring_transactions is
  'Recurring transaction templates. A generated transaction may reference one template; one template/date pair is unique.';

create trigger recurring_transactions_set_updated_at
before update on public.recurring_transactions
for each row
execute function public.set_updated_at();

-- Link generated transactions back to their template (nullable, same-owner).
alter table public.transactions
  add column recurring_transaction_id uuid;

alter table public.transactions
  add constraint transactions_recurring_same_owner_fk
  foreign key (recurring_transaction_id, user_id)
  references public.recurring_transactions (id, user_id)
  on delete set null (recurring_transaction_id)
  on update restrict;

comment on column public.transactions.recurring_transaction_id is
  'Set when this transaction was generated from a recurring template.';
