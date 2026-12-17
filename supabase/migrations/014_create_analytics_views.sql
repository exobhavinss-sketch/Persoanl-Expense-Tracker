-- 014_create_analytics_views.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- security_invoker = true ensures the calling user's RLS policies apply to the
-- underlying tables. Views are read-only conveniences; totals are never stored.

create view public.v_monthly_financial_summary
with (security_invoker = true)
as
select
  t.user_id,
  date_trunc('month', t.transaction_date)::date as month_start,
  coalesce(sum(t.amount) filter (where t.transaction_type = 'income'), 0)::numeric(14, 2) as total_income,
  coalesce(sum(t.amount) filter (where t.transaction_type = 'expense'), 0)::numeric(14, 2) as total_expense,
  (
    coalesce(sum(t.amount) filter (where t.transaction_type = 'income'), 0)
    - coalesce(sum(t.amount) filter (where t.transaction_type = 'expense'), 0)
  )::numeric(14, 2) as net_savings,
  count(*) filter (where t.transaction_type = 'income') as income_count,
  count(*) filter (where t.transaction_type = 'expense') as expense_count
from public.transactions t
group by t.user_id, date_trunc('month', t.transaction_date)::date;

create view public.v_monthly_category_spending
with (security_invoker = true)
as
select
  t.user_id,
  date_trunc('month', t.transaction_date)::date as month_start,
  t.transaction_type,
  t.category_id,
  coalesce(c.name, 'Uncategorized') as category_name,
  coalesce(c.is_food_category, false) as is_food_category,
  sum(t.amount)::numeric(14, 2) as total_amount,
  count(*) as transaction_count
from public.transactions t
left join public.categories c
  on c.id = t.category_id
 and c.user_id = t.user_id
group by
  t.user_id,
  date_trunc('month', t.transaction_date)::date,
  t.transaction_type,
  t.category_id,
  c.name,
  c.is_food_category;

create view public.v_monthly_payment_method_spending
with (security_invoker = true)
as
select
  t.user_id,
  date_trunc('month', t.transaction_date)::date as month_start,
  t.payment_method_id,
  coalesce(pm.name, 'Unspecified') as payment_method_name,
  coalesce(pm.payment_type, 'other') as payment_type,
  sum(t.amount)::numeric(14, 2) as total_amount,
  count(*) as transaction_count
from public.transactions t
left join public.payment_methods pm
  on pm.id = t.payment_method_id
 and pm.user_id = t.user_id
where t.transaction_type = 'expense'
group by
  t.user_id,
  date_trunc('month', t.transaction_date)::date,
  t.payment_method_id,
  pm.name,
  pm.payment_type;

create view public.v_monthly_spending_type_summary
with (security_invoker = true)
as
select
  t.user_id,
  date_trunc('month', t.transaction_date)::date as month_start,
  coalesce(t.spending_type, 'unclassified') as spending_type,
  sum(t.amount)::numeric(14, 2) as total_amount,
  count(*) as transaction_count
from public.transactions t
where t.transaction_type = 'expense'
group by
  t.user_id,
  date_trunc('month', t.transaction_date)::date,
  coalesce(t.spending_type, 'unclassified');

create view public.v_budget_progress
with (security_invoker = true)
as
select
  b.id as budget_id,
  b.user_id,
  b.category_id,
  b.period,
  b.start_date,
  b.end_date,
  b.budget_amount,
  coalesce(sum(t.amount), 0)::numeric(14, 2) as spent_amount,
  (b.budget_amount - coalesce(sum(t.amount), 0))::numeric(14, 2) as remaining_amount,
  round((coalesce(sum(t.amount), 0) / b.budget_amount) * 100, 2) as percent_used
from public.budgets b
left join public.transactions t
  on t.user_id = b.user_id
 and t.transaction_type = 'expense'
 and t.transaction_date between b.start_date and b.end_date
 and (b.category_id is null or t.category_id = b.category_id)
group by b.id;

revoke all on table
  public.v_monthly_financial_summary,
  public.v_monthly_category_spending,
  public.v_monthly_payment_method_spending,
  public.v_monthly_spending_type_summary,
  public.v_budget_progress
from public, anon, authenticated;

grant select on table
  public.v_monthly_financial_summary,
  public.v_monthly_category_spending,
  public.v_monthly_payment_method_spending,
  public.v_monthly_spending_type_summary,
  public.v_budget_progress
to authenticated, service_role;
