# Indexing Strategy

Indexes are defined in `010_create_indexes.sql` plus the inline unique/constraint indexes in `001`–`009`. The table volume is personal finance (small to moderate), so indexes target verified access patterns: RLS ownership filters, date-range analytics, FK integrity checks, duplicate prevention, and background queues — not speculative columns.

## 1. Inline Integrity Indexes (created with tables)

| Index / constraint | Table / columns | Purpose |
|---|---|---|
| PK `id` (all 9 tables) | `id` | Row identity; joins |
| `categories_id_user_type_key` | `(id, user_id, transaction_type)` | Target for composite category FKs |
| `categories_user_type_name_ci_idx` | `(user_id, transaction_type, lower(name))` | Case-insensitive unique category names per user/type; also serves user/type listing |
| `payment_methods_id_user_key` | `(id, user_id)` | Target for composite payment FKs |
| `payment_methods_user_name_ci_idx` | `(user_id, lower(name))` | Unique method names per user; user listing |
| `payment_methods_one_default_per_user_idx` | `(user_id) WHERE is_default` | Guarantee at most one default method |
| `transactions_id_user_key` | `(id, user_id)` | Target for receipts / notification composite FKs |
| `transactions_id_user_type_key` | `(id, user_id, transaction_type)` | Target for food-details expense composite FK |
| `budgets_user_category_period_start_key` | `NULLS NOT DISTINCT (user_id, category_id, period, start_date)` | Prevent duplicate budgets (including overall NULL category) |
| `food_details_transaction_id_key` | `(transaction_id)` unique | Enforce 1:1 food details per transaction |
| `receipts_storage_path_key` | `(storage_path)` unique | One DB row per Storage object |
| `recurring_id_user_key` | `(id, user_id)` | Target for transactions.recurring_transaction_id FK |
| `notification_imports_user_source_dedup_key` | `(user_id, source_app, dedup_key)` unique | Idempotent notification imports |

## 2. Performance & Referential Integrity Indexes (`010`)

| Index | Table | Definition (short) | Why |
|---|---|---|---|
| `categories_parent_fk_idx` | categories | `(parent_category_id, user_id, transaction_type) WHERE parent_category_id IS NOT NULL` | Self-FK lookups on parent delete/update; hierarchy browsing |
| `transactions_user_date_idx` | transactions | `(user_id, transaction_date DESC, id DESC)` | Daily/weekly/monthly/yearly date ranges, recent transaction list, stable pagination |
| `transactions_user_type_date_idx` | transactions | `(user_id, transaction_type, transaction_date DESC)` | Income vs expense aggregates/filters by type and date |
| `transactions_category_fk_idx` | transactions | `(category_id, user_id, transaction_type, transaction_date DESC) WHERE category_id IS NOT NULL` | Category-wise reporting, category delete FK check |
| `transactions_payment_method_fk_idx` | transactions | `(payment_method_id, user_id, transaction_date DESC) WHERE payment_method_id IS NOT NULL` | Payment-method reporting, method delete FK check |
| `transactions_user_spending_type_idx` | transactions | `(user_id, spending_type, transaction_date DESC) WHERE transaction_type='expense' AND spending_type IS NOT NULL` | Needs vs Wants analytics |
| `transactions_user_reference_idx` | transactions | `(user_id, transaction_reference) WHERE transaction_reference IS NOT NULL` | Optional reference duplicate-candidate lookups; **non-unique** |
| `transactions_recurring_occurrence_key` | transactions | UNIQUE `(recurring_transaction_id, transaction_date) WHERE recurring_transaction_id IS NOT NULL` | Prevent duplicate generated occurrences + template FK check |
| `budgets_user_date_range_idx` | budgets | `(user_id, start_date, end_date)` | Find budgets active on a date/period |
| `budgets_category_fk_idx` | budgets | `(category_id, user_id, transaction_type) WHERE category_id IS NOT NULL` | Category delete FK check + category budgets |
| `food_details_user_category_idx` | food_details | `(user_id, food_category)` | Food analytics + RLS user lookup |
| `receipts_user_created_idx` | receipts | `(user_id, created_at DESC)` | User receipt listing |
| `receipts_transaction_fk_idx` | receipts | `(transaction_id, user_id) WHERE transaction_id IS NOT NULL` | Transaction link lookup + FK check |
| `receipts_pending_idx` | receipts | `(created_at) WHERE extraction_status IN ('pending','processing')` | OCR/extraction worker queue |
| `recurring_transactions_due_idx` | recurring_transactions | `(next_occurrence) WHERE is_active` | Scheduler scan for due templates |
| `recurring_transactions_user_idx` | recurring_transactions | `(user_id, is_active, next_occurrence)` | Per-user template listing |
| `recurring_transactions_category_fk_idx` | recurring_transactions | `(category_id, user_id, transaction_type) WHERE category_id IS NOT NULL` | Category delete FK check |
| `recurring_transactions_payment_fk_idx` | recurring_transactions | `(payment_method_id, user_id) WHERE payment_method_id IS NOT NULL` | Payment method delete FK check |

## 3. Access-Pattern Mapping

| Query / operation | Best index |
|---|---|
| User's transactions in date range (any type) | `transactions_user_date_idx` |
| Total income / total expenses / balance for period | `transactions_user_date_idx` (filter by type in aggregate) or `transactions_user_type_date_idx` |
| Income vs expense by month | `transactions_user_type_date_idx` |
| Daily / weekly / monthly / yearly expenditure | `transactions_user_date_idx` + `date_trunc` on `transaction_date` |
| Needs vs Wants | `transactions_user_spending_type_idx` |
| Category-wise spending | `transactions_category_fk_idx` |
| Payment-method-wise spending | `transactions_payment_method_fk_idx` |
| Food income/expense analytics | `transactions_category_fk_idx` + `categories.is_food_category`; `food_details_user_category_idx` for food details |
| Duplicate candidate by reference | `transactions_user_reference_idx` |
| Recurring scheduler | `recurring_transactions_due_idx` |
| OCR queue | `receipts_pending_idx` |
| Notification import queue | `notification_imports_pending_idx` (in `009`) |
| User's receipt list | `receipts_user_created_idx` |
| RLS predicate `user_id = auth.uid()` | Leading `user_id` in `transactions_user_date_idx`, `categories_user_type_name_ci_idx`, `payment_methods_user_name_ci_idx`, `budgets_user_category_period_start_key`, `food_details_user_category_idx`, `receipts_user_created_idx`, `recurring_transactions_user_idx`, `notification_imports_user_source_dedup_key` |

## 4. Deliberately Avoided Indexes

- No separate single-column index on `transactions.user_id` or `transactions.transaction_date` — the composite `(user_id, transaction_date…)` indexes cover both leftmost prefix and range use.
- No index on `transactions.amount`, `merchant_name`, `description`, `notes` — no exact-filter/order access pattern currently; low selectivity or free-text.
- No unique index on `transaction_reference` — references may be missing or reused; duplicate detection is app-assisted.
- No full-text index yet; add later only if search is implemented.
- No BRIN/partitioning at personal data volume; btree indexes are appropriate. Revisit for multi-year large datasets.
- Partial indexes are used for optional/nullable columns to keep indexes small and match filters.

## 5. Maintenance & Verification (after future apply)

- Run `EXPLAIN (ANALYZE, BUFFERS)` on the analytics queries in `ANALYTICS-QUERIES.md` with representative data.
- Check unindexed foreign keys using `pg_constraint` / `pg_attribute` / `pg_index` (same query as Postgres best-practice guide); every FK referencing column in this design has a supporting index.
- Check duplicate/unused indexes via `pg_stat_user_indexes` after real usage; drop indexes that never show scans.
- Keep `ANALYZE` / autovacuum defaults; run `VACUUM (ANALYZE)` after bulk imports (CSV/Android sync).
- Note: every additional index adds write cost on `transactions`. If write volume is low (personal app), current set is fine; if unused, drop the spending-type or reference index after measuring.
