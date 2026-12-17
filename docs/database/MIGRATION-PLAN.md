# Migration Plan

> **STATUS: PROPOSED / NOT EXECUTED.** These files were created for design review only. Do **not** run `supabase db push`, `supabase migration up`, `supabase db reset`, or any SQL against the hosted project until the plan is reviewed and the correct target project/account is confirmed.

## 1. Migration File Order

| Order | File | Objects created / changed | Depends on |
|---|---|---|---|
| 001 | `001_create_profiles.sql` | `set_updated_at()` helper; `profiles` table; updated_at trigger; profiles backfill | `auth.users` (Supabase) |
| 002 | `002_create_categories.sql` | `categories` table; self-FK; unique/expression indexes; updated_at trigger; default category backfill | 001 (`set_updated_at`) |
| 003 | `003_create_payment_methods.sql` | `payment_methods` table; unique/partial indexes; updated_at trigger; default payment methods backfill; `handle_new_user()` + `on_auth_user_created` trigger | 001, 002 |
| 004 | `004_create_transactions.sql` | `transactions` table; composite FKs to categories/payment_methods; updated_at trigger | 002, 003 |
| 005 | `005_create_budgets.sql` | `budgets` table; composite expense-category FK; updated_at trigger | 002 |
| 006 | `006_create_food_details.sql` | `food_details` table; 1:1 expense-transaction composite FK; updated_at trigger | 004 |
| 007 | `007_create_receipts.sql` | `receipts` table; same-owner transaction FK; path constraint; updated_at trigger | 004 |
| 008 | `008_create_recurring_transactions.sql` | `recurring_transactions` table; composite FKs; alters `transactions` to add `recurring_transaction_id` + same-owner FK | 002, 003, 004 |
| 009 | `009_create_notification_imports.sql` | `notification_imports` table; dedup unique constraint; same-owner transaction FK; queue indexes | 004 |
| 010 | `010_create_indexes.sql` | Performance, partial, FK-integrity, and recurring-occurrence unique index | 001–009 |
| 011 | `011_enable_rls.sql` | `ENABLE ROW LEVEL SECURITY` on all 9 tables | 001–009 |
| 012 | `012_create_rls_policies.sql` | Explicit revokes/grants + 35 RLS policies + function execute revokes | 001–009, 011 |
| 013 | `013_create_storage_policies.sql` | Private `receipts` bucket + 4 `storage.objects` policies | Supabase Storage schema |
| 014 *(addition)* | `014_create_analytics_views.sql` | 5 `security_invoker` analytics views + grants | 001–009 |

`014` is an additional proposed migration beyond the initial 13-file list, added to deliver the requested analytics views securely. Omit it if you prefer analytics queries only.

## 2. Dependency Ordering & Circular Reference Check

- **No circular FK declarations.** `transactions` (004) is created before `recurring_transactions` (008). The `transactions.recurring_transaction_id` column and its composite FK are added inside `008` **after** `recurring_transactions` exists. `recurring_transactions` references only `auth.users`, `categories`, and `payment_methods` — never `transactions`.
- **Categories self-reference** is declared within `002` against its own unique key; allowed by PostgreSQL.
- **Composite FK target keys exist before references:**
  - `categories(id, user_id, transaction_type)` in 002 → used by 004, 005, 008.
  - `payment_methods(id, user_id)` in 003 → used by 004, 008.
  - `transactions(id, user_id)` and `(id, user_id, transaction_type)` in 004 → used by 006, 007, 009, 008 link.
  - `recurring_transactions(id, user_id)` in 008 → used by the `transactions` FK in the same file.
- **Helper function** `set_updated_at()` exists from 001 before triggers in 002–008.
- **`handle_new_user()`** is intentionally created in 003 (after categories and payment_methods exist) so it can seed profile + defaults safely.
- **RLS/policies** run after all tables/indexes; Storage policies independent of app-table policies.
- **Views** in 014 run after all tables; use `security_invoker`.

## 3. Pre-Apply Checklist (for the future implementation phase)

1. **Confirm target project:** resolve the Phase 2 mismatch between `.env.local` project and the Supabase MCP-linked account/project; ensure `supabase link` points at the intended project before any push.
2. **Confirm PostgreSQL version** is 15+ (local config targets 17). Features used: `ON DELETE SET NULL (column)`, `UNIQUE NULLS NOT DISTINCT`, `security_invoker` views, column-scoped `SET NULL` on composite FKs.
3. **Local reset prerequisite:** `supabase/config.toml` has `[db.seed] enabled = true` and `sql_paths = ["./seed.sql"]`, but `supabase/seed.sql` does not exist yet. Create an empty `supabase/seed.sql` (or disable seed) before running `supabase db reset` locally; otherwise reset may fail/skip depending on CLI behavior.
4. **Existing data/users:** migrations backfill profiles/categories/payment methods for existing `auth.users`. If production already has categories with same names per user, unique expression index in 002 could fail if duplicates exist — there are no tables yet per Phase 2, so expected empty database. Verify with `to_regclass('public.transactions') is null` before apply.
5. **Auth/trigger permissions:** migration role must be able to create a trigger on `auth.users` and functions in `public`; standard Supabase migrations run as `postgres`. Verify no existing trigger name conflict (`on_auth_user_created`).
6. **Storage:** migration role must be able to insert into `storage.buckets` and create policies on `storage.objects`. Confirm bucket `receipts` does not already exist (if it does, the `ON CONFLICT` updates settings).
7. **Single-user production settings:** review `[auth] enable_signup = true` / `enable_confirmations = false`; disable public signup and add server-side allowlist (see `SECURITY-AND-RLS.md`).
8. **Backups:** take a database backup/snapshot before applying to any non-local project.

## 4. Suggested Local Validation Steps (future, not run now)

```bash
# Review diff/files only (safe):
git status
git diff --stat

# Later, once approved:
supabase start
supabase db reset        # applies migrations + seed locally (requires seed.sql)
supabase migration list

# After local verification & target confirmation:
supabase db push         # remote apply — NOT part of design phase
```

Run `supabase db advisors` / Supabase Security & Performance Advisors locally or via MCP `get_advisors` after local apply and resolve new warnings before remote push.

## 5. Post-Apply Verification SQL (future)

```sql
-- All 9 tables exist
select table_name
from information_schema.tables
where table_schema = 'public'
  and table_name in (
    'profiles','categories','payment_methods','transactions','budgets',
    'food_details','receipts','recurring_transactions','notification_imports'
  )
order by table_name;

-- RLS enabled on all 9
select relname, relrowsecurity
from pg_class
where relnamespace = 'public'::regnamespace
  and relname in (/* same 9 names */)
order by relname;

-- Policy count per table
select tablename, count(*) as policies
from pg_policies
where schemaname = 'public'
group by tablename
order by tablename;

-- Composite FKs and delete actions
select conrelid::regclass as child, conname, pg_get_constraintdef(oid)
from pg_constraint
where contype = 'f'
  and connamespace = 'public'::regnamespace
order by 1, 2;

-- Views
select table_name from information_schema.views
where table_schema = 'public' and table_name like 'v_%';
```

## 6. Rollback / Recovery Considerations

- This is a greenfield schema (no existing app tables). If applying locally fails mid-run, fix migration files and `supabase db reset` again.
- For a remote project, use a maintenance window/snapshot. Destructive rollback would require dropping objects in reverse order (`014` views → `013` bucket/policies → `012` policies/grants → `011` RLS → indexes/tables → helper functions & auth trigger); not included here deliberately.
- Because migrations are additive and no data exists yet, no data-loss migration path is required.

## 7. Implementation Status

| Item | Status |
|---|---|
| SQL files authored | PASS (14 proposed files) |
| Dependency/circular-FK review | PASS (documented above) |
| SQL executed locally | NOT VERIFIED / NOT RUN |
| SQL applied to Supabase remote | NOT VERIFIED / NOT RUN |
| RLS/Storage runtime tests | NOT VERIFIED / NOT RUN |
| Database implementation | **NOT STARTED in this phase** |
