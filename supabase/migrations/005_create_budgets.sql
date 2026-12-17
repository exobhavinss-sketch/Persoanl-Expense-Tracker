-- 005_create_budgets.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Stores budget targets only. Actual spending is always derived from transactions.

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category_id uuid,
  budget_amount numeric(12,2) not null,
  period text not null,
  start_date date not null,
  end_date date not null,
  -- Invariant column: budgets apply to expenses only. It participates in the
  -- composite FK so an income category can never be attached to a budget.
  transaction_type text not null default 'expense',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint budgets_amount_positive_chk
    check (budget_amount > 0),
  constraint budgets_period_chk
    check (period in ('weekly', 'monthly')),
  constraint budgets_date_range_chk
    check (
      end_date >= start_date
      and start_date between date '2000-01-01' and date '2100-12-31'
      and end_date between date '2000-01-01' and date '2100-12-31'
    ),
  constraint budgets_transaction_type_chk
    check (transaction_type = 'expense'),

  -- Prevent duplicate budgets for the same user/category/period/start date.
  -- NULL category_id (overall spending budget) is treated as equal to NULL.
  constraint budgets_user_category_period_start_key
    unique nulls not distinct (user_id, category_id, period, start_date),

  -- Category (when present) must belong to the user and be an expense category.
  constraint budgets_category_same_owner_type_fk
    foreign key (category_id, user_id, transaction_type)
    references public.categories (id, user_id, transaction_type)
    on delete restrict
    on update restrict
);

comment on table public.budgets is
  'Budget targets. category_id NULL = overall spending budget; non-NULL = category budget. Spending totals are derived, never stored.';
comment on column public.budgets.transaction_type is
  'Always expense; exists to enforce an expense-category composite FK.';

create trigger budgets_set_updated_at
before update on public.budgets
for each row
execute function public.set_updated_at();
