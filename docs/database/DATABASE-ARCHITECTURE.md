# Database Architecture

## 1. Purpose & Scope

Personal Expense Tracker is a private personal-finance application for one authorized user, accessed via responsive web, PWA, Android, and future companion tooling. Phase 3 is **database design and documentation only**: the SQL files under `supabase/migrations/` are proposals and have **not been executed** against any Supabase project.

- **Database:** Supabase PostgreSQL 15+ (local Supabase config targets major version 17).
- **Auth:** Supabase Auth (`auth.users` is the owner anchor).
- **Storage:** Supabase Storage, private `receipts` bucket.
- **Currency / timezone defaults:** `INR` and `Asia/Kolkata`, configurable per profile.

## 2. Design Principles

1. **One ledger for income and expenses.** `transactions` stores both with a positive `amount` and a `transaction_type` (`income`/`expense`). Direction never comes from a negative amount.
2. **Ownership is structural, not just filtered.** Every user table has `user_id` (or `id` for `profiles`) with RLS. Where child rows reference other user rows, **composite foreign keys include `user_id`** so a user cannot link to another user's rows even though FK checks bypass RLS.
3. **Enums as text + CHECK.** Fixed value sets are `text` with named `CHECK` constraints, avoiding PostgreSQL enum migration friction while remaining type-safe at the database boundary.
4. **Derived values are not stored.** Budget spending, balances, monthly totals, and analytics are computed from `transactions` through queries/views. `budgets` stores only the target amount and period.
5. **Classification invariants live in the schema.** Income rows cannot carry Needs/Wants (`spending_type` must be `NULL`); expense rows always carry `need`, `want`, or `unclassified`.
6. **Defaults are per-user copies.** Seeded categories and payment methods are owned rows (`user_id NOT NULL`), never shared global rows. This keeps RLS and account deletion simple.
7. **Provenance is first-class.** Transactions track `source`, optional `transaction_reference`, optional `recurring_transaction_id`; receipts and notification imports link back to transactions; imports have an idempotency key.
8. **Sensitive data is minimized.** `payment_methods` stores only labels/type/provider. Receipts live in a private bucket and are read through signed/authenticated access, never public URLs.

## 3. The Nine Tables

| # | Table | Role | Ownership key | Key relationships |
|---|---|---|---|---|
| 1 | `profiles` | Personal preferences (name, email, avatar, currency, timezone) | `id → auth.users.id` | 1:1 with `auth.users` |
| 2 | `categories` | User-owned income/expense categories, optional hierarchy, food flag, seeded defaults | `user_id → auth.users.id` | Self parent FK; referenced by transactions, budgets, recurring templates |
| 3 | `payment_methods` | Cash, wallets, UPI, cards, bank transfer, other (no credentials) | `user_id → auth.users.id` | Referenced by transactions and recurring templates |
| 4 | `transactions` | **Core ledger** for income and expenses | `user_id → auth.users.id` | Category + payment method + optional recurring template; parent of food details, receipts, notification imports |
| 5 | `budgets` | Weekly/monthly target amounts; per-category or overall | `user_id → auth.users.id` | Optional expense category |
| 6 | `food_details` | Food-specific metadata (1:1 with expense transaction) | `user_id → auth.users.id` | `transaction_id` unique; expense transactions only |
| 7 | `receipts` | Private screenshot/bill metadata + OCR extraction status/data | `user_id → auth.users.id` | Optional transaction; private Storage object via `storage_path` |
| 8 | `recurring_transactions` | Templates for repeating income/expenses | `user_id → auth.users.id` | Optional category/payment method; generated transactions link back |
| 9 | `notification_imports` | Idempotent import queue/log for Android payment notifications | `user_id → auth.users.id` | Optional transaction; unique `(user_id, source_app, dedup_key)` |

### Standard Columns & Lifecycle

- **Primary keys:** UUID (`gen_random_uuid()`), suitable for offline/IndexedDB-generated IDs, Android sync, and CSV imports without collisions. Note: UUIDv4 is random; at personal-finance volumes index fragmentation is negligible. UUIDv7 can be substituted later if desired.
- **Timestamps:** `created_at`/`updated_at` are `timestamptz not null default now()`; `updated_at` is maintained by trigger `public.set_updated_at()` on mutable tables.
- **User deletion:** all user data cascades from `auth.users(id)` (`ON DELETE CASCADE`).
- **Transaction date/time:** `transaction_date` is the local calendar date in the profile's timezone (default `Asia/Kolkata`), stored as `date`; `transaction_time` is optional local `time`. Analytics group by these local dates directly, avoiding timezone drift. Default currency `INR` lives on `profiles.currency`; amounts are stored in major units (`numeric(12,2)`).

## 4. Transaction Classification Rules

| Rule | Enforcement |
|---|---|
| Amounts positive | `CHECK (amount > 0)` on transactions, budgets, recurring, food quantity, extracted amount |
| Type valid | `CHECK transaction_type in ('income','expense')` |
| Income never Needs/Wants | `CHECK ((type='income' AND spending_type IS NULL) OR (type='expense' AND spending_type IN ('need','want','unclassified')))` on transactions and recurring templates |
| Category matches type & owner | Composite FK `(category_id, user_id, transaction_type)` → `categories(id, user_id, transaction_type)` |
| Payment method belongs to user | Composite FK `(payment_method_id, user_id)` → `payment_methods(id, user_id)` |
| Dates sane | `date` type + range `2000-01-01..2100-12-31`; budgets `end_date >= start_date`; recurring `next_occurrence >= start_date` |
| Source valid | `manual`, `screenshot`, `notification`, `recurring` |

## 5. Normalization Notes

- **3NF core:** profiles, categories, payment methods, transactions, budgets, food details, receipts, recurring templates, and notification imports are separate relations with FKs; no repeating groups.
- **Controlled denormalization:** `food_details.user_id`, `receipts.user_id`, `notification_imports.user_id` duplicate the parent owner. This is intentional for simple, indexable RLS predicates and for composite FKs that enforce ownership. Consistency is guaranteed by foreign keys (`(transaction_id, user_id)` and the expense invariant key), so the duplicate cannot diverge.
- **Invariant columns:** `food_details.transaction_type` and `budgets.transaction_type` are always `'expense'`. They exist solely to participate in composite FKs that prevent attaching food details or budgets to income records/categories. This is a deliberate trade-off for declarative integrity.
- **Budgets vs derived spending:** `budgets` stores no spent/remaining totals. `v_budget_progress` computes them live.
- **No category duplication in food details:** `food_details` stores food-specific attributes; base category (`Food`, `Groceries`, etc.) remains on `transactions.category_id`.

## 6. Transaction References & Duplicate Detection

- **References are optional and not assumed unique.** Many UPI/bank payments lack a reference; manual entries may omit it. `transactions.transaction_reference` is nullable, trimmed/length-checked, and indexed non-uniquely by `(user_id, transaction_reference)` for candidate lookup.
- **Soft duplicate detection (application layer):** when adding a transaction, query candidates by `user_id` + optional reference, plus a window on `(amount, transaction_date ± 1 day, transaction_time ± few minutes, merchant_name)` and show a "possible duplicate" warning. Never hard-block solely on reference.
- **Hard idempotency where safe:**
  - `recurring_transactions`: partial unique index on `transactions(recurring_transaction_id, transaction_date) WHERE recurring_transaction_id IS NOT NULL` guarantees at most one generated transaction per template per date. Generation must advance `next_occurrence` in the same DB transaction (compare-and-swap/`SELECT ... FOR UPDATE`).
  - `notification_imports`: unique `(user_id, source_app, dedup_key)`; Android companion supplies a stable hash per notification.
  - `receipts`: unique `storage_path`; one DB row per stored object.
  - `categories`: unique `(user_id, transaction_type, lower(name))`; `payment_methods`: unique `(user_id, lower(name))`; one default payment method per user via partial unique index.
- **File/receipt OCR duplicates:** use `storage_path` uniqueness and app-side hash of file content (optionally stored in `extracted_data`) before creating a second transaction.

## 7. Single-User Application Design

The schema remains multi-user-safe and **never hardcodes a user UUID** in SQL policies. The single-authorised-account restriction is an application-level control:

1. In production Supabase Auth settings, disable public sign-ups (the local `supabase/config.toml` currently has `enable_signup = true` and `enable_confirmations = false` — tighten before production). Create the one authorized account manually/invite.
2. Enforce an allowlist server-side: in the request proxy (`src/proxy.ts` when added), Server Actions, and Route Handlers, verify the authenticated user's id/email matches `AUTHORIZED_USER_ID` / `AUTHORIZED_USER_EMAIL` from server-only environment variables; reject all other sessions.
3. Optionally add a Supabase Auth **Before User Created** hook to reject signups not matching the allowlist at the platform level.
4. RLS still enforces per-row ownership for the authenticated user (`auth.uid()`); it is not used to hardcode a particular UUID, so local development, tests, and future authorized users remain possible.
5. Never expose the `service_role` key; browser/PWA/Android clients use the publishable key and the signed-in user's JWT. Use service role only in trusted server contexts if ever needed.

## 8. Storage Architecture

- Private bucket **`receipts`** (`public = false`), 10 MB limit, MIME allowlist: PNG, JPEG, WebP, PDF.
- Object path convention: **`<user_id>/<filename>`** (for example `<uuid>/2026-12-18-screenshot.png`).
- Storage policies in `013_create_storage_policies.sql` restrict SELECT/INSERT/UPDATE/DELETE to the authenticated user's own folder (`(storage.foldername(name))[1] = auth.uid()::text`).
- `receipts.storage_path` enforces the same prefix in PostgreSQL (`split_part(storage_path, '/', 1) = user_id::text`, no leading slash, no `..`).
- No public URLs: serve receipts through short-lived signed URLs created server-side or via authenticated download. Test read/list/delete as both allowed and denied users. Deleting a DB row does not delete the Storage object; app/server-side cleanup is required (and `auth.users` deletion requires cleaning Storage objects separately).

## 9. Future Compatibility

| Future need | Schema support |
|---|---|
| Android mobile / PWA / desktop | Supabase Auth + RLS + publishable key; UUID IDs; timestamptz/date fields |
| Google Pay / Samsung Wallet records | `payment_methods.provider` (`google_pay`, `samsung_wallet`); `transactions.source = 'notification'`; no assumption of direct provider APIs |
| Android notification import | `notification_imports` with `source_app`, `dedup_key`, sanitized payload, status queue, optional transaction link |
| Screenshot OCR (Tesseract.js) | `receipts.extraction_status`, `extracted_data` jsonb, private storage; `transactions.source = 'screenshot'`; `receipts.transaction_id` link |
| Receipt image storage | Private `receipts` bucket + folder RLS + path consistency check |
| Offline sync (IndexedDB) | Client-generated UUID PKs allow idempotent upserts; `created_at`/`updated_at` present on mutable entities; unique constraints prevent duplicate recurring/import entries. A future `updated_at`-based pull cursor can be added |
| CSV exports | Direct select on user tables/views under RLS; stable column names; no secrets in DB |
| Monthly reports | `v_monthly_financial_summary`, category/payment/spending-type views, `v_budget_progress` |
| Future custom timezone/currency | `profiles.timezone` and `profiles.currency` configurable; local-date modeling keeps grouping consistent |

## 10. Assumptions & Verified Status

- **Verified from repository:** Next.js 16.5.3 / React 19 / TS project, `@supabase/ssr` clients exist, `.env.local` names present, `supabase/config.toml` exists with migrations enabled and local Postgres major version 17, Supabase CLI 2.109.1 present.
- **Not verified / not executed:** no SQL was run; the linked remote project's Postgres version/settings are not confirmed (Phase 2 noted a Supabase MCP account/project mismatch); migrations are proposed files only. See `MIGRATION-PLAN.md` and `PHASE-3-DATABASE-DESIGN-REPORT.md`.
