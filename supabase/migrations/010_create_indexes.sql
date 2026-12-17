-- 010_create_indexes.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Purpose-specific indexes. Primary-key, unique-constraint, and natural-key
-- indexes are created inline with their tables in 001-009; this file adds
-- query, RLS-ownership, and referential-integrity indexes.

-- categories: supports self-referencing FK checks and child lookups.
create index categories_parent_fk_idx
  on public.categories (parent_category_id, user_id, transaction_type)
  where parent_category_id is not null;

-- transactions: date-range listing / daily-weekly-monthly-yearly analytics.
create index transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc, id desc);

-- transactions: income vs expense aggregates and type filters.
create index transactions_user_type_date_idx
  on public.transactions (user_id, transaction_type, transaction_date desc);

-- transactions: category reporting + composite FK integrity on category delete/update.
create index transactions_category_fk_idx
  on public.transactions (category_id, user_id, transaction_type, transaction_date desc)
  where category_id is not null;

-- transactions: payment-method reporting + composite FK integrity.
create index transactions_payment_method_fk_idx
  on public.transactions (payment_method_id, user_id, transaction_date desc)
  where payment_method_id is not null;

-- transactions: needs/wants analytics (expenses only).
create index transactions_user_spending_type_idx
  on public.transactions (user_id, spending_type, transaction_date desc)
  where transaction_type = 'expense' and spending_type is not null;

-- transactions: duplicate-candidate lookups on optional references (non-unique by design).
create index transactions_user_reference_idx
  on public.transactions (user_id, transaction_reference)
  where transaction_reference is not null;

-- transactions: idempotent recurring generation — at most one generated
-- transaction per recurring template per occurrence date.
create unique index transactions_recurring_occurrence_key
  on public.transactions (recurring_transaction_id, transaction_date)
  where recurring_transaction_id is not null;

-- budgets: active budget lookups by date range.
create index budgets_user_date_range_idx
  on public.budgets (user_id, start_date, end_date);

-- budgets: category FK integrity and category-budget lookups.
create index budgets_category_fk_idx
  on public.budgets (category_id, user_id, transaction_type)
  where category_id is not null;

-- food_details: food analytics and RLS ownership lookups.
create index food_details_user_category_idx
  on public.food_details (user_id, food_category);

-- receipts: user receipt listing.
create index receipts_user_created_idx
  on public.receipts (user_id, created_at desc);

-- receipts: link lookups + composite FK integrity.
create index receipts_transaction_fk_idx
  on public.receipts (transaction_id, user_id)
  where transaction_id is not null;

-- receipts: background OCR/extraction queue.
create index receipts_pending_idx
  on public.receipts (created_at)
  where extraction_status in ('pending', 'processing');

-- recurring_transactions: scheduler scan for due active templates.
create index recurring_transactions_due_idx
  on public.recurring_transactions (next_occurrence)
  where is_active;

-- recurring_transactions: per-user template listing.
create index recurring_transactions_user_idx
  on public.recurring_transactions (user_id, is_active, next_occurrence);

-- recurring_transactions: composite FK integrity indexes.
create index recurring_transactions_category_fk_idx
  on public.recurring_transactions (category_id, user_id, transaction_type)
  where category_id is not null;

create index recurring_transactions_payment_fk_idx
  on public.recurring_transactions (payment_method_id, user_id)
  where payment_method_id is not null;
