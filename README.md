# Personal Expense Tracker

A private personal-finance application for tracking income and expenses, built with **Next.js 16** and **Supabase** (PostgreSQL, Auth, Storage, Row Level Security).

The database layer (Phase 3) is designed and documented, and the migration set has been applied and verified against the hosted Supabase project (Phase 4). Phase 5 adds the authentication layer: server-verified Supabase Auth sessions, sign-in, password recovery, sign-out, route protection, and profile display. Phase 6 adds transaction management: add, edit, and delete transactions, a searchable/filterable/sortable ledger, and real totals and recent activity on the dashboard.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1–2 | Project setup, Supabase project and clients | Done |
| 3 | Database design and documentation | Done |
| 4 | Hosted migrations, constraints, RLS, storage, analytics views | Done — verified read-only against hosted Postgres 17 |
| 5 | Authentication and protected workspace shell (sign-in, recovery, sign-out, profile) | Done - feature screens follow; authenticated flows need credential verification |
| 6 | Transaction management (add/edit/delete, history search/filters/sorting/pagination, dashboard totals and recent transactions) | Done - automated checks pass; authenticated UI flows need sign-in verification |

Post-migration verification confirmed on the hosted project:

- **14 / 14 migrations** applied, 0 pending, 0 failed.
- **9 tables** with 9 primary keys, 19 foreign keys, 9 unique and 49 check constraints.
- **42 indexes** (22 unique, 15 partial, 2 expression).
- **RLS enabled on all 9 tables**, 35 policies scoped to `authenticated` and `auth.uid()`; `anon` has no access.
- Private **`receipts`** bucket with 4 owner-folder Storage policies.
- **5 analytics views**, all `security_invoker = true`.

A local verification report is written to `reports/PHASE-4-POST-MIGRATION-VERIFICATION.md` and the Phase 6 implementation notes to `reports/PHASE-6-COMPLETION-REPORT.md` (the `reports/` directory is git-ignored).

## Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript 5
- **Styling:** Tailwind CSS 4
- **Backend:** Supabase — PostgreSQL 17, Auth, Storage, RLS, SQL views
- **Supabase clients:** `@supabase/ssr`, `@supabase/supabase-js`
- **Forms & validation:** React Hook Form, Zod
- **UI & data:** TanStack Table, Recharts, Framer Motion, next-themes, Sonner, Lucide icons, date-fns
- **Offline-ready:** `idb` (IndexedDB) with UUID primary keys in the schema

## Database

Nine application tables in the `public` schema, all owned per user and protected by RLS:

| Table | Purpose |
| --- | --- |
| `profiles` | Per-user preferences (name, email, avatar, currency, timezone) |
| `categories` | User-owned income/expense categories with optional hierarchy and a food flag |
| `payment_methods` | Cash, wallets, UPI, cards, bank transfer, other (no credentials stored) |
| `transactions` | Core ledger for both income and expenses |
| `budgets` | Weekly/monthly targets, per-category or overall |
| `food_details` | 1:1 food metadata for expense transactions |
| `receipts` | Private receipt/bill metadata and OCR extraction state |
| `recurring_transactions` | Templates for repeating income and expenses |
| `notification_imports` | Idempotent import queue for Android payment notifications |

Analytics views: `v_budget_progress`, `v_monthly_category_spending`, `v_monthly_financial_summary`, `v_monthly_payment_method_spending`, `v_monthly_spending_type_summary`.

### Design principles

- **One ledger:** income and expenses share `transactions`; amounts are always positive and direction comes from `transaction_type`.
- **Ownership is structural:** every table is keyed to `auth.users(id)`; composite foreign keys include `user_id` so rows can never reference another user's data, even though FK checks bypass RLS.
- **Defaults are per-user rows:** the signup trigger `handle_new_user()` provisions a default profile, categories, and payment methods for each new user — never shared global rows.
- **Invariants live in the schema:** `CHECK` constraints and composite FKs enforce valid enums, positive amounts, date ranges, and the income/expense spending-type rules.
- **Receipts stay private:** objects live under `<user_id>/<filename>` in a private bucket; Storage policies and a `receipts.storage_path` check both enforce the owner prefix.

Full design reference lives in [`docs/database/`](docs/database):

- [`DATABASE-ARCHITECTURE.md`](docs/database/DATABASE-ARCHITECTURE.md) — design principles, tables, normalization, storage
- [`TABLE-REFERENCE.md`](docs/database/TABLE-REFERENCE.md) — columns, defaults, constraints
- [`ER-DIAGRAM.md`](docs/database/ER-DIAGRAM.md) — relationships
- [`MIGRATION-PLAN.md`](docs/database/MIGRATION-PLAN.md) — migration order and verification SQL
- [`SECURITY-AND-RLS.md`](docs/database/SECURITY-AND-RLS.md) — ownership model, policies, grants
- [`ANALYTICS-QUERIES.md`](docs/database/ANALYTICS-QUERIES.md) — view definitions and usage
- [`INDEXING-STRATEGY.md`](docs/database/INDEXING-STRATEGY.md) — index rationale

### Migrations

Migrations are ordered and idempotent-friendly SQL files under `supabase/migrations/`:

| # | File | Purpose |
| --- | --- | --- |
| 001 | `create_profiles` | Profiles, signup trigger, updated-at trigger |
| 002 | `create_categories` | Categories, uniqueness, hierarchy |
| 003 | `create_payment_methods` | Payment methods and defaults |
| 004 | `create_transactions` | Core ledger table |
| 005 | `create_budgets` | Budgets with `UNIQUE NULLS NOT DISTINCT` |
| 006 | `create_food_details` | Food metadata linked to expense transactions |
| 007 | `create_receipts` | Receipt metadata and storage path checks |
| 008 | `create_recurring_transactions` | Recurring templates |
| 009 | `create_notification_imports` | Notification import queue |
| 010 | `create_indexes` | Expression, partial, and lookup indexes |
| 011 | `enable_rls` | Enable RLS on all application tables |
| 012 | `create_rls_policies` | 35 owner-scoped policies and grants |
| 013 | `create_storage_policies` | Private `receipts` bucket and 4 object policies |
| 014 | `create_analytics_views` | 5 `security_invoker` analytics views |

`supabase/seed.sql` is intentionally comment-only: migrations `001`–`003` plus the signup trigger provision default rows per user, so no seed inserts are needed.

## Getting started

### Prerequisites

- Node.js 20+ and npm
- Supabase CLI 2.109.x (for local stack and linked-project commands)
- Docker (only if running the local Supabase stack)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env.local` and fill in the values from your Supabase project settings:

```bash
cp .env.example .env.local
```

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project origin, e.g. `https://<project-ref>.supabase.co` (https only; `http://localhost:54321` allowed for local) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable (anon) key, `sb_publishable_...` or legacy anon key |

`src/lib/config/env.ts` validates both values at startup: placeholders, embedded credentials, paths/queries, and non-https remote URLs are rejected, and secret keys (`sb_secret_...` / service role) are refused in `NEXT_PUBLIC_*` variables. Never put a secret or service-role key in a public env var.

### 3. Run the app

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

## Transaction management

Phase 6 turns the placeholder transaction screens and dashboard cards into a working, user-scoped ledger. No schema migration was needed — it builds on the existing `transactions` table, composite foreign keys, `CHECK` constraints, RLS policies, and the `v_monthly_financial_summary` view.

### Routes

| Route | Purpose |
| --- | --- |
| `/transactions` | Full ledger for all income and expenses, with a type filter |
| `/income` | Income-only history; the type is forced server-side and income categories are shown |
| `/expenses` | Expense-only history; the type is forced server-side and Needs/Wants classification is shown |

All three routes share one `TransactionsPageView` server component and the same client components, so behavior and design stay consistent without duplicated page logic.

### Features

- **Add transaction:** modal form with Income/Expense selector, title, positive INR amount, category, payment method, date, optional description, and Needs/Wants classification (required for expenses only). Validated with React Hook Form + Zod on the client and re-validated with the same schema in the Server Action. Disables inputs/submit while pending, locks duplicate submits, and reports success/failure via inline alert and toast.
- **Edit transaction:** the same pre-filled form; server re-validates and re-checks ownership. Switching Expense → Income hides and clears Needs/Wants and stores `spending_type = NULL`; Income → Expense requires choosing Needs or Wants.
- **Delete transaction:** confirmation dialog names the transaction (title, type, amount, category, date) with Cancel focused by default; delete is server-verified, user-scoped, and confirmed before the row disappears.
- **History:** every row shows category icon, title, income/expense badge and color distinction, Needs/Wants badge for expenses, formatted INR amount, category, payment method, date, optional description, and edit/delete actions.
- **Search, filters, sorting:** URL-driven GET form. Search matches title or description; filters cover type (`/transactions` only), category, payment method, date range, and Needs/Wants; sorting offers newest, oldest, highest amount, and lowest amount. All filters combine in one user-scoped query; pagination keeps filters and sort intact (10 transactions per page). Empty states distinguish "no transactions yet", "no matches", and out-of-range pages.
- **Dashboard:** existing summary cards now show real all-time **Current balance** (income − expenses), **Total income**, and **Total expenses** in INR; a new **Recent transactions** section lists the five newest entries (or a real empty/error state). The Budgets card remains a marked placeholder for a later phase.
- **Money formatting:** amounts are converted to integer paise for arithmetic and formatted with `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` (e.g. `₹1,23,456.78`).

### Validation and ownership rules

- Amounts must be positive, up to 2 decimals, and within `numeric(12,2)` limits (`9,999,999,999.99`).
- An expense requires `spending_type` of `need` or `want`; income stores `NULL`. Legacy `unclassified` expenses display as "Unclassified" and require choosing Needs/Wants when edited.
- Category must belong to the signed-in user and match the transaction type; payment method must belong to the signed-in user.
- Dates must be real calendar dates between `2000-01-01` and `2100-12-31`; titles are 1–120 characters; descriptions are ≤500 characters.
- `user_id` is never accepted from client input; Server Actions derive it from the verified session and scope every read/update/delete by both `id` and `user_id`, in addition to RLS.

## Supabase workflow

### Local stack

```bash
supabase start
supabase db reset        # applies migrations 001–014 plus seed.sql
```

Local API `http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323`. `supabase/config.toml` targets PostgreSQL major version 17 and enables `[experimental.pgdelta]`.

### Linked (hosted) project

```bash
supabase link --project-ref <project-ref>
supabase migration list --linked       # compare local vs remote history
supabase db push --linked              # apply new migrations
supabase db query --linked "select ..."  # read-only SQL
supabase db advisors --linked --type security
```

> **Note:** on CLI 2.109.1 `db push` may print `Warning: failed to cache migrations catalog: ...` on Windows when pg-delta is enabled. This warning is emitted **after** all migrations commit and is non-fatal — it only means the local catalog cache under `supabase/.temp/pgdelta/` was not written (the CA bundle is referenced by a container path that is not bind-mounted). It does not affect migration execution or schema state.

## Project structure

```
.
├─ src/
│  ├─ app/
│  │  ├─ (app)/                  # Protected workspace (dashboard, transactions, income, expenses, ...)
│  │  │  ├─ layout.tsx           # requireUser() + AppShell + Toaster
│  │  │  ├─ dashboard/page.tsx   # Real totals and recent transactions
│  │  │  ├─ transactions/page.tsx
│  │  │  ├─ income/page.tsx
│  │  │  └─ expenses/page.tsx
│  │  ├─ (auth)/                 # Sign-in, forgot/reset password
│  │  ├─ actions/                # Server Actions (auth.ts, transactions.ts)
│  │  └─ auth/callback/          # OAuth/email callback route
│  ├─ components/
│  │  ├─ auth/                   # Auth forms and card layout
│  │  ├─ layout/                 # AppShell, PageHeader, navigation, logout form
│  │  ├─ transactions/           # Shared form, dialogs, filters, list, page view, badges/icons
│  │  └─ ui/                     # Hand-rolled primitives (button, input, select, textarea, dialog, alert, toaster, ...)
│  ├─ lib/
│  │  ├─ auth/                   # Session guards, redirect rules, validation, display helpers
│  │  ├─ config/env.ts           # Validated public Supabase env
│  │  ├─ supabase/               # Browser/client, server client, cookie helpers
│  │  ├─ transactions/           # Types, INR/date formatting, Zod schema, URL filters, Supabase queries
│  │  └─ utils/cn.ts
│  └─ proxy.ts                   # Session refresh and route protection proxy
├─ supabase/
│  ├─ config.toml                # Local stack + linked project config
│  ├─ migrations/                # 001–014 SQL migrations
│  ├─ seed.sql                   # Comment-only by design
│  └─ .temp/                     # Local CLI state (git-ignored)
├─ docs/database/                # Schema, RLS, analytics, indexing docs
├─ reports/                      # Local verification reports (git-ignored)
├─ .env.example
└─ package.json
```

## Security model

- Every table has RLS enabled; policies target `authenticated` only and filter on `auth.uid()`.
- `anon` has no table or view privileges; `service_role` is server-side only and never used in client code.
- Transaction Server Actions verify the session with `getCurrentUser()` before parsing input, never trust a client `user_id`, re-validate with the shared Zod schema, check category/payment-method ownership, and scope updates/deletes by both row id and `user_id`. Query filters are sanitized before building PostgREST search expressions, and client-facing errors are static messages.
- Signup trigger and SECURITY DEFINER functions pin an empty `search_path`, and application functions are not executable by `anon` or `authenticated`.
- Receipt files are stored in a private bucket and accessed through owner-scoped policies; receipts are never exposed via public URLs.
- The schema is multi-user-safe, while the product is intended for a single authorized account — before production, disable public signups, enable email confirmations, and enforce an allowlist in server-side code.

## Developer

**Bhavin Shankur** — Open Source Project Developer  
B.Tech – Artificial Intelligence and Machine Learning, MIT Vishwaprayag University

### About the Developer

Hi, I'm Bhavin Shankur, an Open Source Project Developer and B.Tech student specializing in Artificial Intelligence and Machine Learning at MIT Vishwaprayag University.

I'm passionate about software development, building practical applications, exploring emerging technologies, and creating solutions to real-world problems.

I enjoy working with modern web technologies, databases, and AI-powered tools to develop useful, accessible, and reliable software.

This Personal Expense Tracker is one of my projects, built to explore modern full-stack development while creating a practical financial management solution.

### Developer Links

- GitHub: [https://github.com/exobhavinss-sketch](https://github.com/exobhavinss-sketch)
