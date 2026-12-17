# Security and RLS

This document describes the proposed Row Level Security (RLS), Data API privilege, Storage, and single-user security model. **Nothing has been applied to any database.** All policies are designed for the `authenticated` Postgres role with `auth.uid()`; no user UUID is hardcoded.

## 1. Defense Layers

1. **Auth:** Supabase Auth identifies the user; browser/PWA/Android use the publishable key + user JWT.
2. **Table privileges (GRANT):** explicit `GRANT` to `authenticated` only; `anon` and `PUBLIC` get nothing; `service_role` keeps admin access server-side only.
3. **RLS:** enabled on all 9 tables (`011`); per-operation policies (`012`) restrict rows to the owner.
4. **Composite FKs:** enforce that referenced category/payment method/transaction/recurring template/import belongs to the same user and matches type invariants (RLS does not apply to FK checks).
5. **CHECK constraints:** validate amounts, dates, enums, classification invariants, receipt path prefix, payload shape.
6. **Storage RLS:** private `receipts` bucket; folder ownership `<user_id>/...`; no public bucket.
7. **Application authorization:** single authorized user enforced in server/proxy layer and Auth settings, not by hardcoded UUID in SQL.

## 2. Policy Pattern

Every owner predicate uses the cached-initplan form:

```sql
(select auth.uid()) is not null
and user_id = (select auth.uid())
```

- `(select auth.uid())` is evaluated once per statement rather than per row (RLS performance best practice).
- `is not null` makes unauthenticated/null behavior explicit; combined with `TO authenticated` and `auth.uid()` returning NULL when unauthenticated, access is denied by default.
- Every `UPDATE` policy has both `USING` (which rows can be updated) and `WITH CHECK` (row after update still belongs to the user). This prevents changing `user_id` to another user.
- `INSERT` uses `WITH CHECK` so rows can only be created for the caller.
- `DELETE` uses `USING` so only owned rows can be deleted.
- No policy uses `auth.role()`, `user_metadata`, or `true`.

## 3. RLS Coverage Matrix

| Table | RLS enabled | SELECT | INSERT | UPDATE (USING + WITH CHECK) | DELETE | Ownership predicate |
|---|---|---|---|---|---|---|
| `profiles` | Yes | Own | Own | Own | **No policy** (delete only via `auth.users` cascade) | `id = (select auth.uid())` |
| `categories` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `payment_methods` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `transactions` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `budgets` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `food_details` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `receipts` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `recurring_transactions` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |
| `notification_imports` | Yes | Own | Own | Own | Own | `user_id = (select auth.uid())` |

**Policy counts:** 3 (`profiles`) + 8 × 4 = **35 policies** in `012_create_rls_policies.sql`.

### Why several tables deny access by default
- `profiles` has no DELETE policy: deleting a profile row independently of the Auth user creates inconsistent state. Deleting the Auth user cascades to the profile.
- New/unmigrated tables: `011` enables RLS immediately; tables without applicable policies deny all Data API access.

### Cross-owner reference protection beyond RLS
Examples:
- User A cannot create a transaction pointing at User B's category because FK `(category_id,user_id,transaction_type)` requires `categories.user_id = transactions.user_id`. If User A sets `user_id = A` and `category_id = B's category`, FK fails. RLS also blocks selecting B's category.
- `transactions.user_id` updates are blocked by `WITH CHECK`.
- `receipts (transaction_id,user_id)` and `notification_imports (transaction_id,user_id)` prevent linking to another user's transaction.
- `food_details` requires the parent transaction to be expense and owned by the same user via the composite FK.

## 4. Data API Grants

In `012_create_rls_policies.sql`:

```sql
revoke all on table ... from public, anon, authenticated;
grant usage on schema public to authenticated;
grant select, insert, update, delete on table ... to authenticated;
grant all on table ... to service_role;
```

- `anon`: **no privileges** on any application table and no policies target anon.
- `authenticated`: table privileges granted, then RLS filters rows (defense in depth). Without GRANT, Supabase's current default (auto-expose disabled) would also deny API access; explicit grants keep deployments predictable across legacy/new projects.
- `service_role`: full table access for trusted server/admin operations; bypasses RLS by platform design. Its key is server-only and must **never** be placed in `NEXT_PUBLIC_*` variables or client bundles.
- Helper functions (`handle_new_user`, `set_updated_at`) have `EXECUTE` revoked from `public`, `anon`, `authenticated`; they are not RPC endpoints. `handle_new_user` is `SECURITY DEFINER` with `set search_path = ''`, schema-qualified references, and only used as an `auth.users` trigger; it does not accept user input.
- `set_updated_at` is not `SECURITY DEFINER`, uses empty search_path, and only sets `NEW.updated_at`.

## 5. Storage Security (Separate from PostgreSQL Table RLS)

Storage access is controlled by **policies on `storage.objects`** (managed by Supabase, RLS already active there) plus **bucket visibility**. Our migration `013_create_storage_policies.sql` does not alter the `storage` schema; it inserts a bucket row and adds four policies.

| Setting / Policy | Value |
|---|---|
| Bucket | `receipts`, `public = false` (private) |
| Limits | 10 MB, MIME allowlist: `image/png`, `image/jpeg`, `image/webp`, `application/pdf` |
| Path convention | `<auth user uuid>/<filename>` |
| SELECT / INSERT / UPDATE / DELETE | Allowed only when `bucket_id = 'receipts'` AND `(storage.foldername(name))[1] = (select auth.uid()::text)` |
| UPDATE | Has both `USING` and `WITH CHECK` (needed for overwrite/upsert; `upsert` also requires SELECT + INSERT + UPDATE) |
| Anonymous access | No policy → denied |

- Policy relies on folder path only (not `owner`/`owner_id` columns) to avoid dependence on Storage schema column changes.
- `receipts.storage_path` CHECK enforces the same prefix, so DB metadata and Storage object ownership cannot point at another user's folder.
- **No public URLs.** Clients obtain temporary signed URLs (short expiry) created server-side or use authenticated download. Never call `getPublicUrl` for the `receipts` bucket.
- Deleting a `receipts` row does not delete the Storage object; delete the Storage object via the Storage API first/atomically in a server action/queue. Deleting an auth user removes DB rows by cascade but not Storage objects — a cleanup routine is required for GDPR-style hard deletion.
- Test with two distinct users: user B must be unable to list/read/update/delete user A's object, including guessed paths.

### RLS Testing Checklist (after future apply)

1. As user A, insert/select/update/delete own rows in every table → allowed.
2. As user A, read/update/delete user B's rows → 0 rows/no effect or `42501`/policy error.
3. As user A, attempt insert with `user_id = B` or update `user_id` to B → blocked by RLS `WITH CHECK`.
4. As user A, insert transaction with B's category/payment method, or income category on expense → blocked.
5. As user A, insert `food_details` on income transaction → blocked.
6. As user A, insert receipt with `storage_path` not starting with own `user_id` → CHECK failure.
7. As `anon`, query any table/Storage object → denied.
8. As user A, query views → only own aggregates; confirm `security_invoker=true` prevents definer leakage.
9. Storage: A uploads to own folder succeeds; A uploading to B's folder or bucket root fails policy.
10. Profile: no DELETE policy; DELETE attempt deletes 0 rows / is denied.

## 6. Sensitive Data Rules

- `payment_methods`: label/type/provider only — no card numbers, CVV, expiry, UPI PIN, bank passwords, or auth tokens.
- `notification_imports.notification_payload`: only minimal sanitized JSON object; strip OTPs, full account numbers, card numbers, unrelated notification text. Prefer storing only extracted amount/merchant/reference. Keep payload small (recommended ≤ 4 KB, app-enforced).
- `receipts.extracted_data`: sanitized OCR output only; no raw auth data. Images/PDFs are private.
- Logs/errors/CSV exports must mask account references; never log keys or JWTs.
- `.env.local` stays git-ignored; report/audit files must not include secrets. Only publishable Supabase key is used client-side.

## 7. Single-User Authorization (Application Layer, No Hardcoded UUID in SQL)

- RLS policies intentionally use `auth.uid()` only, so the schema is not tied to one UUID and supports local/dev/testing accounts.
- Production single-account enforcement:
  1. Disable public signups in Supabase Auth (Dashboard + hosted `config`); create the single authorized user manually/invite.
  2. Add server-side allowlist check in the request proxy and every Server Action/Route Handler that handles user data: reject unless `user.id === process.env.AUTHORIZED_USER_ID` (or allowed email) configured as a **server-only** env var (never `NEXT_PUBLIC_`).
  3. Optional Auth **Before User Created** hook rejecting non-allowlisted signups at the platform.
  4. `supabase/config.toml` currently shows `enable_signup = true` and `enable_confirmations = false` for local dev — do not copy those settings to production; review Auth settings in the production project.
- RLS remains the last line of defense if an unauthorized authenticated account somehow exists: they would see only their own (empty) data, never the owner's.

## 8. Known Security/Operational Considerations

- **Service role** bypasses RLS; never expose it. Server-side admin tasks should be tightly scoped.
- **`auth.uid()` caching + policy indexes:** owner columns are indexed (leading `user_id` in composite/unique/partial indexes) to keep RLS predicates fast.
- **`SECURITY DEFINER`:** only `handle_new_user()` uses it (required for profile/seed insert during auth signup); has `search_path = ''`, no parameters, revoked execute. Supabase database advisors should be run after apply to re-check function warnings.
- **Postgres 15+ features used:** column-scoped `SET NULL (col)`, `UNIQUE NULLS NOT DISTINCT`, `security_invoker` views. Confirm target project version before applying. Local `config.toml` targets 17.
- **Storage bucket migration:** assumes the migration role can `INSERT` into `storage.buckets` and create policies on `storage.objects` (standard Supabase hosted/local behavior); verify after future apply.
- **Not verified:** no policies/SQL executed; live security verification is pending implementation phase.
