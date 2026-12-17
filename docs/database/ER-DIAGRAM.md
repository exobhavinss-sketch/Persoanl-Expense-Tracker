# Entity Relationship Diagram

This diagram covers all **nine** application tables plus the external Supabase `auth.users` table that owns every row. Receipt objects are stored in Supabase Storage (`storage.objects`, private `receipts` bucket) and linked logically through `receipts.storage_path`.

```mermaid
erDiagram
  auth_users ||--|| profiles : "has one profile"
  auth_users ||--o{ categories : "owns"
  auth_users ||--o{ payment_methods : "owns"
  auth_users ||--o{ transactions : "owns"
  auth_users ||--o{ budgets : "owns"
  auth_users ||--o{ food_details : "owns"
  auth_users ||--o{ receipts : "owns"
  auth_users ||--o{ recurring_transactions : "owns"
  auth_users ||--o{ notification_imports : "owns"

  categories |o--o{ categories : "parent of"
  categories ||--o{ transactions : "classifies"
  categories ||--o{ budgets : "targets (expense only)"
  categories ||--o{ recurring_transactions : "classifies"

  payment_methods ||--o{ transactions : "paid via"
  payment_methods ||--o{ recurring_transactions : "paid via"

  transactions ||--o| food_details : "has optional food details"
  transactions |o--o{ receipts : "linked to"
  transactions |o--o{ notification_imports : "created from"
  recurring_transactions |o--o{ transactions : "generates"

  auth_users {
    uuid id PK "Supabase auth.users.id"
    text email
  }

  profiles {
    uuid id PK, FK "references auth.users.id"
    text full_name
    text email
    text avatar_url
    text currency "default INR"
    text timezone "default Asia/Kolkata"
    timestamptz created_at
    timestamptz updated_at
  }

  categories {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    text name
    text transaction_type "income | expense"
    uuid parent_category_id FK "self-reference, same owner/type"
    text icon
    text color
    boolean is_food_category
    boolean is_default
    timestamptz created_at
    timestamptz updated_at
  }

  payment_methods {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    text name
    text payment_type "cash | upi | credit_card | debit_card | wallet | bank_transfer | other"
    text provider "e.g. google_pay, samsung_wallet (no credentials)"
    boolean is_default
    timestamptz created_at
    timestamptz updated_at
  }

  transactions {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    numeric amount "positive numeric(12,2)"
    text transaction_type "income | expense"
    uuid category_id FK "same owner and same transaction_type"
    text spending_type "NULL for income; need | want | unclassified for expense"
    uuid payment_method_id FK "same owner"
    text merchant_name
    text description
    date transaction_date
    time transaction_time
    text source "manual | screenshot | notification | recurring"
    text transaction_reference "optional, not unique"
    text notes
    uuid recurring_transaction_id FK "nullable, same owner"
    timestamptz created_at
    timestamptz updated_at
  }

  budgets {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    uuid category_id FK "nullable = overall budget; expense-only"
    numeric budget_amount "positive numeric(12,2)"
    text period "weekly | monthly"
    date start_date
    date end_date
    text transaction_type "always expense (invariant)"
    timestamptz created_at
    timestamptz updated_at
  }

  food_details {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    uuid transaction_id FK, UK "one-to-one, expense transactions only"
    text transaction_type "always expense (invariant)"
    text food_category "breakfast | lunch | dinner | snacks | beverages | fast_food | groceries | online_food | other"
    text food_item
    text restaurant_name
    text food_type "homemade | restaurant | street_food | online_delivery | other"
    numeric quantity
    text notes
    timestamptz created_at
    timestamptz updated_at
  }

  receipts {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    uuid transaction_id FK "nullable, same owner"
    text storage_path UK "private bucket path, starts with user_id"
    text original_filename
    text mime_type
    bigint file_size
    text extraction_status "pending | processing | completed | failed | confirmed"
    jsonb extracted_data
    timestamptz created_at
    timestamptz updated_at
  }

  recurring_transactions {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    numeric amount "positive numeric(12,2)"
    text transaction_type "income | expense"
    uuid category_id FK "same owner and transaction_type"
    uuid payment_method_id FK "same owner"
    text spending_type "same rules as transactions"
    text description
    text frequency "daily | weekly | monthly | yearly"
    date start_date
    date end_date
    date next_occurrence
    boolean is_active
    timestamptz created_at
    timestamptz updated_at
  }

  notification_imports {
    uuid id PK
    uuid user_id FK "references auth.users.id"
    text source_app
    text dedup_key "unique per user + source_app"
    jsonb notification_payload "optional, sanitized"
    numeric extracted_amount
    text extracted_merchant
    text extracted_reference
    uuid transaction_id FK "nullable, same owner"
    text processing_status "pending | processing | completed | failed | ignored | duplicate"
    timestamptz received_at
    timestamptz created_at
  }
```

## Relationship Summary

| Relationship | Type | Foreign key / ownership rule |
|---|---|---|
| `auth.users` → `profiles` | One-to-one (required) | `profiles.id`; `ON DELETE CASCADE` |
| `auth.users` → every other user table | One-to-many | `user_id`; `ON DELETE CASCADE` |
| `categories` → `categories` | Optional self-referencing hierarchy | `(parent_category_id, user_id, transaction_type)` → same row keys; must share owner and type |
| `categories` → `transactions` | One-to-many (optional) | `(category_id, user_id, transaction_type)`; deleting a category sets `transactions.category_id` to `NULL` |
| `categories` → `budgets` | One-to-many (optional) | `(category_id, user_id, transaction_type)`; expense categories only; `ON DELETE RESTRICT` |
| `categories` → `recurring_transactions` | One-to-many (optional) | `(category_id, user_id, transaction_type)`; `ON DELETE RESTRICT` |
| `payment_methods` → `transactions` | One-to-many (optional) | `(payment_method_id, user_id)`; deleting a method sets `transactions.payment_method_id` to `NULL` |
| `payment_methods` → `recurring_transactions` | One-to-many (optional) | `(payment_method_id, user_id)`; `ON DELETE SET NULL` |
| `transactions` → `food_details` | **One-to-one** (optional) | `transaction_id` unique + composite FK `(transaction_id, user_id, transaction_type = 'expense')`; `ON DELETE CASCADE` |
| `transactions` → `receipts` | One-to-many | `(transaction_id, user_id)`; `transaction_id` nullable (receipt may be uploaded before linking); `ON DELETE SET NULL` |
| `transactions` → `notification_imports` | One-to-many | `(transaction_id, user_id)`; nullable; `ON DELETE SET NULL` |
| `recurring_transactions` → `transactions` | One-to-many (optional per transaction) | `(recurring_transaction_id, user_id)`; at most one generated transaction per template per date (partial unique index); `ON DELETE SET NULL` |

## Ownership & Storage Notes

- **Every** user-owned row is tied to `auth.users.id` directly (`profiles.id`) or through `user_id`. RLS checks `auth.uid()` against that owner.
- Composite foreign keys include `user_id` (and `transaction_type` where relevant), so a row can never reference another user's category, payment method, transaction, or recurring template — even though foreign-key checks bypass RLS.
- `receipts.storage_path` must begin with `user_id` (`split_part(storage_path, '/', 1) = user_id::text`), matching the private Storage bucket policies in `013_create_storage_policies.sql`.
- `notification_payload` is an optional sanitized JSON object; raw sensitive notification data must never be persisted.
