-- 011_enable_rls.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Enable Row Level Security on every user-owned table in the exposed public schema.
-- Policies are created separately in 012_create_rls_policies.sql.
-- Once RLS is enabled, a table with no applicable policy denies access by default.

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.payment_methods enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;
alter table public.food_details enable row level security;
alter table public.receipts enable row level security;
alter table public.recurring_transactions enable row level security;
alter table public.notification_imports enable row level security;
