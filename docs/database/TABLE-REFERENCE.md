# Table Reference

All tables live in schema `public`. Every table is owned by `auth.users.id` directly (`profiles.id`) or via `user_id uuid not null references auth.users(id) on delete cascade`. All tables have RLS enabled (see `SECURITY-AND-RLS.md`).

Conventions: `id uuid PK default gen_random_uuid()`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (auto-updated by trigger). Status: **proposed, not executed**.

---

## 1. `profiles` (`001_create_profiles.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | — | PK, FK → `auth.users(id)` ON DELETE CASCADE |
| `full_name` | text | YES | — | Max 120 chars (soft length check) |
| `email` | text | YES | — | Mirrors auth email; max 320 |
| `avatar_url` | text | YES | — | Optional URL |
| `currency` | text | NO | `'INR'` | CHECK `^[A-Z]{3}$` |
| `timezone` | text | NO | `'Asia/Kolkata'` | 1–64 chars |
| `created_at` | timestamptz | NO | `now()` | |
| `updated_at` | timestamptz | NO | `now()` | Trigger-maintained |

- **Backfill:** existing `auth.users` inserted with `ON CONFLICT DO NOTHING`.
- **Profile creation for new users:** trigger `on_auth_user_created` → `handle_new_user()` (created in `003`).
- **Delete:** no API DELETE policy; deleted via `auth.users` cascade.

## 2. `categories` (`002_create_categories.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `name` | text | NO | — | Trimmed length 1–60 |
| `transaction_type` | text | NO | — | `income` \| `expense` |
| `parent_category_id` | uuid | YES | — | Composite self-FK with `user_id, transaction_type`; ON DELETE SET NULL (`parent_category_id` only) |
| `icon` | text | YES | — | UI icon name (e.g. Lucide) |
| `color` | text | YES | — | Hex `#RRGGBB` |
| `is_food_category` | boolean | NO | `false` | Marks Food/Groceries; drives food analytics |
| `is_default` | boolean | NO | `false` | True for seeded categories |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | |

**Constraints/indexes:** unique `(id, user_id, transaction_type)`; unique expression `(user_id, transaction_type, lower(name))`; partial index on `(parent_category_id, user_id, transaction_type)`.

**Seeded default categories (per user, `is_default = true`):**

- **Expense:** Food (`is_food_category`), Transportation, Shopping, Education, Entertainment, Technology, Healthcare, Bills, Groceries (`is_food_category`), Personal, Other.
- **Income:** Salary, Freelancing, Business, Pocket Money, Gifts, Other Income.

**Delete:** if referenced by transactions, `transactions.category_id` becomes `NULL`; if referenced by budgets/recurring templates, `ON DELETE RESTRICT` blocks deletion; child categories become top-level (`parent_category_id` NULL). Custom categories are fully supported.

## 3. `payment_methods` (`003_create_payment_methods.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `name` | text | NO | — | 1–80 chars |
| `payment_type` | text | NO | — | `cash`, `upi`, `credit_card`, `debit_card`, `wallet`, `bank_transfer`, `other` |
| `provider` | text | YES | — | e.g. `google_pay`, `samsung_wallet`; 1–80 chars |
| `is_default` | boolean | NO | `false` | At most one `true` per user |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | |

**Constraints/indexes:** unique `(id, user_id)`; unique `(user_id, lower(name))`; unique partial `(user_id) WHERE is_default`. **No card numbers, UPI PINs, CVV, bank credentials, or passwords** — enforced by design and documented via table comment; application must never send such fields.

**Seeded defaults per user:** Cash (default, `cash`), Google Pay (`upi`, provider `google_pay`), Samsung Wallet (`wallet`, provider `samsung_wallet`), UPI (`upi`), Credit Card (`credit_card`), Debit Card (`debit_card`), Bank Transfer (`bank_transfer`), Other (`other`).

**Delete:** referenced transactions set `payment_method_id` to `NULL`; recurring templates set `payment_method_id` to `NULL`.

## 4. `transactions` (`004_create_transactions.sql`, altered in `008`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `amount` | numeric(12,2) | NO | — | CHECK `> 0`; major units in profile currency |
| `transaction_type` | text | NO | — | `income` \| `expense` |
| `category_id` | uuid | YES | — | Composite FK `(category_id,user_id,transaction_type)` → `categories`; ON DELETE SET NULL (`category_id`) |
| `spending_type` | text | YES | — | `NULL` for income; `need` \| `want` \| `unclassified` for expense |
| `payment_method_id` | uuid | YES | — | Composite FK `(payment_method_id,user_id)` → `payment_methods`; ON DELETE SET NULL (`payment_method_id`) |
| `merchant_name` | text | YES | — | Max 120 |
| `description` | text | YES | — | Max 500 |
| `transaction_date` | date | NO | `current_date` | Local calendar date (profile timezone); range 2000-01-01..2100-12-31 |
| `transaction_time` | time | YES | — | Local time |
| `source` | text | NO | `'manual'` | `manual`, `screenshot`, `notification`, `recurring` |
| `transaction_reference` | text | YES | — | Optional; 1–128 trimmed; **not unique** |
| `notes` | text | YES | — | Max 2000 |
| `recurring_transaction_id` | uuid | YES | — | Added in `008`; composite FK `(recurring_transaction_id,user_id)` → `recurring_transactions(id,user_id)`; ON DELETE SET NULL |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | |

**Constraints:** unique `(id, user_id)`; unique `(id, user_id, transaction_type)`; checks listed above. **Indexes:** see `INDEXING-STRATEGY.md`.

**Delete behavior:** deleting a transaction cascades `food_details`; sets `receipts.transaction_id` and `notification_imports.transaction_id` to `NULL`; preserves ledger history otherwise.

## 5. `budgets` (`005_create_budgets.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `category_id` | uuid | YES | — | `NULL` = overall spending budget; non-NULL = category budget |
| `budget_amount` | numeric(12,2) | NO | — | CHECK `> 0` |
| `period` | text | NO | — | `weekly` \| `monthly` |
| `start_date` / `end_date` | date | NO | — | CHECK `end_date >= start_date`; range 2000–2100 |
| `transaction_type` | text | NO | `'expense'` | Invariant `= 'expense'` for composite FK |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | |

**Constraints/indexes:** unique `NULLS NOT DISTINCT (user_id, category_id, period, start_date)` prevents duplicate budgets including overall (NULL category) budgets; composite FK `(category_id, user_id, transaction_type)` → expense category only, ON DELETE RESTRICT; indexes `budgets_user_date_range_idx`, `budgets_category_fk_idx`.

**Derived values:** never stored. Spending/remaining/percent are computed by `v_budget_progress` from `transactions` within `[start_date, end_date]`.

## 6. `food_details` (`006_create_food_details.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `transaction_id` | uuid | NO | — | **Unique** (1:1); composite FK `(transaction_id,user_id,transaction_type)` → `transactions`; ON DELETE CASCADE |
| `transaction_type` | text | NO | `'expense'` | Invariant `= 'expense'` |
| `food_category` | text | NO | — | `breakfast`, `lunch`, `dinner`, `snacks`, `beverages`, `fast_food`, `groceries`, `online_food`, `other` |
| `food_item` | text | YES | — | Max 160 |
| `restaurant_name` | text | YES | — | Max 160 |
| `food_type` | text | YES | — | `homemade`, `restaurant`, `street_food`, `online_delivery`, `other` |
| `quantity` | numeric(8,2) | YES | — | CHECK `> 0` when present |
| `notes` | text | YES | — | Max 1000 |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | `updated_at` is an addition for edit tracking |

**Invariants:** only valid for **expense** transactions, enforced declaratively by the composite FK with constant `transaction_type = 'expense'`; one row per transaction. Food-category consistency (`transactions.category_id` should be a food category) is validated in application/Zod and workflows; any expense transaction may optionally carry food details.

## 7. `receipts` (`007_create_receipts.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `transaction_id` | uuid | YES | — | Composite FK `(transaction_id,user_id)` → `transactions`; ON DELETE SET NULL |
| `storage_path` | text | NO | — | Unique; max 512; must start with `user_id/`; no `..` or leading `/` |
| `original_filename` | text | NO | — | 1–255 trimmed |
| `mime_type` | text | NO | — | `image/png`, `image/jpeg`, `image/webp`, `application/pdf` |
| `file_size` | bigint | NO | — | CHECK `> 0 AND <= 10485760` (10 MB) |
| `extraction_status` | text | NO | `'pending'` | `pending`, `processing`, `completed`, `failed`, `confirmed` |
| `extracted_data` | jsonb | YES | — | Must be JSON object if present; sanitized OCR output |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | `updated_at` added for status updates |

**Storage:** private `receipts` bucket; paths `<user_id>/<filename>`; no public URLs. Multiple receipts may attach to one transaction; unattached receipts are allowed (nullable `transaction_id`).

## 8. `recurring_transactions` (`008_create_recurring_transactions.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `amount` | numeric(12,2) | NO | — | CHECK `> 0` |
| `transaction_type` | text | NO | — | `income` \| `expense` |
| `category_id` | uuid | YES | — | Composite FK same owner/type → categories; ON DELETE RESTRICT |
| `payment_method_id` | uuid | YES | — | Composite FK same owner → payment_methods; ON DELETE SET NULL |
| `spending_type` | text | YES | — | Same rules as transactions |
| `description` | text | YES | — | Max 500 |
| `frequency` | text | NO | — | `daily`, `weekly`, `monthly`, `yearly` |
| `start_date` | date | NO | `current_date` | |
| `end_date` | date | YES | — | Optional; must be `>= start_date` |
| `next_occurrence` | date | NO | — | Must be `>= start_date` and `<= 2100-12-31` |
| `is_active` | boolean | NO | `true` | |
| `created_at` / `updated_at` | timestamptz | NO | `now()` | |

**Duplicate prevention:** `transactions.recurring_transaction_id` + partial unique index `transactions_recurring_occurrence_key (recurring_transaction_id, transaction_date)` where non-null. Scheduler indexes: partial `next_occurrence WHERE is_active`.

## 9. `notification_imports` (`009_create_notification_imports.sql`)

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` | PK |
| `user_id` | uuid | NO | — | FK → `auth.users(id)` CASCADE |
| `source_app` | text | NO | — | 1–64 trimmed (e.g. `google_pay`, `samsung_wallet`) |
| `dedup_key` | text | NO | — | 1–128; client-generated idempotency key |
| `notification_payload` | jsonb | YES | — | Optional sanitized JSON object; keep small; never OTPs/account/card numbers |
| `extracted_amount` | numeric(12,2) | YES | — | CHECK `> 0` if present |
| `extracted_merchant` | text | YES | — | Max 160 |
| `extracted_reference` | text | YES | — | Max 128 |
| `transaction_id` | uuid | YES | — | Composite FK `(transaction_id,user_id)` → `transactions`; ON DELETE SET NULL |
| `processing_status` | text | NO | `'pending'` | `pending`, `processing`, `completed`, `failed`, `ignored`, `duplicate` |
| `received_at` | timestamptz | NO | `now()` | Device receipt time |
| `created_at` | timestamptz | NO | `now()` | Server insert time |

**Constraints/indexes:** unique `(user_id, source_app, dedup_key)`; indexes `(user_id, processing_status, received_at desc)`, partial `(received_at) WHERE processing_status IN ('pending','processing')`, partial `(transaction_id, user_id) WHERE transaction_id IS NOT NULL`.

---

## Default-Seed Summary

| Seed | Where created | New users | Existing users at migration time |
|---|---|---|---|
| Profile row | `001` backfill + `003` `handle_new_user()` trigger | Yes (trigger) | Yes (`001` backfill) |
| 17 default categories | `002` backfill + `003` trigger | Yes | Yes (`002` backfill) |
| 8 default payment methods | `003` backfill + trigger | Yes | Yes (`003` backfill) |

## Foreign-Key / On-Delete Matrix

| Child column(s) | Parent | On delete |
|---|---|---|
| `profiles.id` | `auth.users(id)` | CASCADE |
| all `user_id` columns | `auth.users(id)` | CASCADE |
| `transactions (category_id,user_id,transaction_type)` | `categories (id,user_id,transaction_type)` | SET NULL (`category_id`) |
| `transactions (payment_method_id,user_id)` | `payment_methods (id,user_id)` | SET NULL (`payment_method_id`) |
| `transactions (recurring_transaction_id,user_id)` | `recurring_transactions (id,user_id)` | SET NULL (`recurring_transaction_id`) |
| `categories (parent_category_id,user_id,transaction_type)` | `categories (id,user_id,transaction_type)` | SET NULL (`parent_category_id`) |
| `budgets (category_id,user_id,transaction_type)` | `categories` | RESTRICT |
| `recurring_transactions (category_id,user_id,transaction_type)` | `categories` | RESTRICT |
| `recurring_transactions (payment_method_id,user_id)` | `payment_methods` | SET NULL (`payment_method_id`) |
| `food_details (transaction_id,user_id,transaction_type)` | `transactions` | CASCADE |
| `receipts (transaction_id,user_id)` | `transactions` | SET NULL (`transaction_id`) |
| `notification_imports (transaction_id,user_id)` | `transactions` | SET NULL (`transaction_id`) |

> Column-scoped `SET NULL (column)` and `UNIQUE NULLS NOT DISTINCT` require PostgreSQL 15+. Local config targets PostgreSQL 17; confirm the target Supabase project version before applying.
