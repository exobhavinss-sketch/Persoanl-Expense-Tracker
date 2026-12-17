# Analytics Queries

Analytics are computed on demand from `transactions`; no totals are stored. All views in `014_create_analytics_views.sql` use `security_invoker = true`, so RLS restricts every result to the signed-in user. Views are read-only and granted to `authenticated` (and `service_role`), never `anon`.

## Conventions

- **Dates:** `transaction_date` is the local calendar date in the profile's timezone (default `Asia/Kolkata`). Grouping uses `transaction_date` directly — no UTC conversion needed for daily/weekly/monthly/yearly reports. `created_at` remains UTC `timestamptz`.
- **Currency:** amounts are returned in the profile currency (default `INR`); formatting happens in the UI. No currency conversion is performed because each profile has a single `currency`.
- **Time filters:** pass explicit `[start_date, end_date]` inclusive bounds (`$1`, `$2`) so indexes on `(user_id, transaction_date)` are used. Avoid wrapping `transaction_date` in functions in the WHERE clause.
- **RLS:** in application queries via the authenticated client, policies filter rows automatically. Adding `user_id = (select auth.uid())` is optional but makes intent and index usage explicit. Views include `user_id` so the client can also filter by it.
- **Signs:** all amounts are positive; income/expense direction comes from `transaction_type`.

## Proposed Views

| View | Returns |
|---|---|
| `v_monthly_financial_summary` | Per user/month: `total_income`, `total_expense`, `net_savings`, `income_count`, `expense_count` |
| `v_monthly_category_spending` | Per user/month/type/category: `category_name`, `is_food_category`, `total_amount`, `transaction_count` |
| `v_monthly_payment_method_spending` | Per user/month/payment method (expense only): `payment_method_name`, `payment_type`, `total_amount`, `transaction_count` |
| `v_monthly_spending_type_summary` | Per user/month/spending type (expense only): `total_amount`, `transaction_count` |
| `v_budget_progress` | Per budget: `budget_amount`, derived `spent_amount`, `remaining_amount`, `percent_used` for the budget date range/category |

Example (authenticated client):

```sql
select *
from public.v_monthly_financial_summary
where user_id = (select auth.uid())
order by month_start desc;
```

## Required Analytics

### 1. Total income, total expenses, current balance

```sql
select
  coalesce(sum(amount) filter (where transaction_type = 'income'), 0)::numeric(14,2)  as total_income,
  coalesce(sum(amount) filter (where transaction_type = 'expense'), 0)::numeric(14,2) as total_expense,
  (
    coalesce(sum(amount) filter (where transaction_type = 'income'), 0)
    - coalesce(sum(amount) filter (where transaction_type = 'expense'), 0)
  )::numeric(14,2) as current_balance
from public.transactions;
```

### 2. Monthly savings

```sql
select month_start, total_income, total_expense, net_savings
from public.v_monthly_financial_summary
order by month_start desc;
```

Or directly for one month (`$1` = first day of month, `$2` = first day of next month):

```sql
select
  coalesce(sum(amount) filter (where transaction_type = 'income'), 0)::numeric(14,2)  as income,
  coalesce(sum(amount) filter (where transaction_type = 'expense'), 0)::numeric(14,2) as expense,
  (
    coalesce(sum(amount) filter (where transaction_type = 'income'), 0)
    - coalesce(sum(amount) filter (where transaction_type = 'expense'), 0)
  )::numeric(14,2) as savings
from public.transactions
where transaction_date >= $1::date and transaction_date < $2::date;
```

### 3. Daily expenditure

```sql
select
  transaction_date as expense_date,
  sum(amount)::numeric(14,2) as total_expense,
  count(*) as transaction_count
from public.transactions
where transaction_type = 'expense'
  and transaction_date between $1::date and $2::date
group by transaction_date
order by transaction_date;
```

### 4. Weekly expenditure (ISO weeks, Monday start)

```sql
select
  date_trunc('week', transaction_date)::date as week_start,
  sum(amount)::numeric(14,2) as total_expense
from public.transactions
where transaction_type = 'expense'
  and transaction_date between $1::date and $2::date
group by date_trunc('week', transaction_date)::date
order by week_start;
```

### 5. Monthly expenditure

```sql
select
  date_trunc('month', transaction_date)::date as month_start,
  sum(amount)::numeric(14,2) as total_expense
from public.transactions
where transaction_type = 'expense'
  and transaction_date between $1::date and $2::date
group by date_trunc('month', transaction_date)::date
order by month_start;
```

### 6. Yearly expenditure

```sql
select
  date_trunc('year', transaction_date)::date as year_start,
  sum(amount)::numeric(14,2) as total_expense
from public.transactions
where transaction_type = 'expense'
  and transaction_date between $1::date and $2::date
group by date_trunc('year', transaction_date)::date
order by year_start;
```

### 7. Needs vs Wants (expense only)

```sql
select
  coalesce(spending_type, 'unclassified') as spending_type,
  sum(amount)::numeric(14,2) as total_amount,
  count(*) as transaction_count,
  round(100.0 * sum(amount) / nullif(sum(sum(amount)) over (), 0), 2) as percentage
from public.transactions
where transaction_type = 'expense'
  and transaction_date between $1::date and $2::date
group by coalesce(spending_type, 'unclassified')
order by total_amount desc;
```

Monthly breakdown: `select month_start, spending_type, total_amount from public.v_monthly_spending_type_summary where month_start between date_trunc('month',$1::date) and date_trunc('month',$2::date) order by month_start, total_amount desc;`

Income rows have `spending_type IS NULL`, so they never appear in Needs/Wants even if a filter is forgotten.

### 8. Food expenditure

```sql
select
  date_trunc('month', t.transaction_date)::date as month_start,
  t.category_id,
  c.name as category_name,
  sum(t.amount)::numeric(14,2) as total_food_expense,
  count(*) as transaction_count
from public.transactions t
join public.categories c
  on c.id = t.category_id and c.user_id = t.user_id
where t.transaction_type = 'expense'
  and c.is_food_category = true
  and t.transaction_date between $1::date and $2::date
group by date_trunc('month', t.transaction_date)::date, t.category_id, c.name
order by month_start, total_food_expense desc;
```

Food details breakdown (by `food_category` / `food_type`):

```sql
select
  coalesce(fd.food_category, 'unspecified') as food_category,
  coalesce(fd.food_type, 'unspecified') as food_type,
  sum(t.amount)::numeric(14,2) as total_amount,
  count(*) as transaction_count
from public.transactions t
left join public.food_details fd
  on fd.transaction_id = t.id and fd.user_id = t.user_id
where t.transaction_type = 'expense'
  and t.transaction_date between $1::date and $2::date
  and (fd.id is not null or t.category_id in (
    select id from public.categories where user_id = t.user_id and is_food_category
  ))
group by coalesce(fd.food_category, 'unspecified'), coalesce(fd.food_type, 'unspecified')
order by total_amount desc;
```

Simpler monthly view: `select month_start, category_name, total_amount from public.v_monthly_category_spending where transaction_type = 'expense' and is_food_category = true order by month_start desc;`

### 9. Category-wise expenditure

```sql
select
  t.category_id,
  coalesce(c.name, 'Uncategorized') as category_name,
  sum(t.amount)::numeric(14,2) as total_amount,
  count(*) as transaction_count
from public.transactions t
left join public.categories c
  on c.id = t.category_id and c.user_id = t.user_id
where t.transaction_type = 'expense'
  and t.transaction_date between $1::date and $2::date
group by t.category_id, c.name
order by total_amount desc;
```

### 10. Payment-method-wise expenditure

```sql
select
  t.payment_method_id,
  coalesce(pm.name, 'Unspecified') as payment_method_name,
  sum(t.amount)::numeric(14,2) as total_amount,
  count(*) as transaction_count
from public.transactions t
left join public.payment_methods pm
  on pm.id = t.payment_method_id and pm.user_id = t.user_id
where t.transaction_type = 'expense'
  and t.transaction_date between $1::date and $2::date
group by t.payment_method_id, pm.name
order by total_amount desc;
```

Monthly: `select month_start, payment_method_name, total_amount from public.v_monthly_payment_method_spending order by month_start desc;`

### 11. Income vs expense comparison

```sql
select
  month_start,
  total_income,
  total_expense,
  net_savings,
  case when total_income > 0
    then round(100.0 * net_savings / total_income, 2)
    else null
  end as savings_rate_pct
from public.v_monthly_financial_summary
order by month_start desc;
```

### 12. Average daily spending

Two useful definitions:

**A. Average per active spending day** (days with at least one expense):

```sql
select round(avg(daily_total), 2) as avg_daily_spending
from (
  select transaction_date, sum(amount) as daily_total
  from public.transactions
  where transaction_type = 'expense'
    and transaction_date between $1::date and $2::date
  group by transaction_date
) d;
```

**B. Average per calendar day in range** (counts zero-spend days):

```sql
select round(
  coalesce(sum(amount), 0)::numeric
  / greatest(($2::date - $1::date) + 1, 1),
  2
) as avg_daily_spending
from public.transactions
where transaction_type = 'expense'
  and transaction_date between $1::date and $2::date;
```

### 13. Budget progress (derived)

```sql
select budget_id, category_id, period, start_date, end_date,
       budget_amount, spent_amount, remaining_amount, percent_used
from public.v_budget_progress
order by end_date desc;
```

`v_budget_progress` joins each budget to expense transactions in its date range, filtering by `category_id` when non-NULL (overall budget when NULL). No denormalized spent totals exist.

## Performance Notes

- Filters on `user_id` + `transaction_date` use `transactions_user_date_idx`; type-filtered aggregates use `transactions_user_type_date_idx`.
- Weekly/monthly/yearly `date_trunc` prevents index-only grouping by bucket, but the date-range predicate still uses the btree index and groups only the matched window. For very large histories, add a materialized view or a `date_bucket` helper later; not needed at personal scale.
- Use views for UI dashboards; reserve ad-hoc SQL for CSV/report exports.
- When aggregating `sum(amount)` cast to `numeric(14,2)` to keep JSON output consistent.
