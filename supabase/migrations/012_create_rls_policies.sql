-- 012_create_rls_policies.sql
-- PROPOSED MIGRATION ONLY — review before applying.
-- Explicit Data API grants + ownership policies using auth.uid().
-- No user UUID is hardcoded. All policies target the authenticated role only.

-- ---------------------------------------------------------------------------
-- 1. Privileges (least privilege)
-- ---------------------------------------------------------------------------
-- No anonymous table access.
revoke all on table
  public.profiles,
  public.categories,
  public.payment_methods,
  public.transactions,
  public.budgets,
  public.food_details,
  public.receipts,
  public.recurring_transactions,
  public.notification_imports
from public, anon, authenticated;

grant usage on schema public to authenticated;

-- Signed-in users get table privileges; row visibility/modification is then
-- restricted by the RLS policies below.
grant select, insert, update, delete on table
  public.profiles,
  public.categories,
  public.payment_methods,
  public.transactions,
  public.budgets,
  public.food_details,
  public.receipts,
  public.recurring_transactions,
  public.notification_imports
to authenticated;

-- Server-side service_role keeps full access for trusted backend/admin use only.
-- NEVER expose the service_role/secret key to browser or mobile clients.
grant all on table
  public.profiles,
  public.categories,
  public.payment_methods,
  public.transactions,
  public.budgets,
  public.food_details,
  public.receipts,
  public.recurring_transactions,
  public.notification_imports
to service_role;

-- Trigger/helper functions are not RPC endpoints.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. profiles (owner key is id; DELETE intentionally has no policy)
-- ---------------------------------------------------------------------------
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) is not null and id = (select auth.uid()));

create policy profiles_insert_own
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) is not null and id = (select auth.uid()));

create policy profiles_update_own
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) is not null and id = (select auth.uid()))
  with check ((select auth.uid()) is not null and id = (select auth.uid()));

-- No DELETE policy: profile rows are deleted only through auth.users cascade.

-- ---------------------------------------------------------------------------
-- 3. categories
-- ---------------------------------------------------------------------------
create policy categories_select_own
  on public.categories for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy categories_insert_own
  on public.categories for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy categories_update_own
  on public.categories for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy categories_delete_own
  on public.categories for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. payment_methods
-- ---------------------------------------------------------------------------
create policy payment_methods_select_own
  on public.payment_methods for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy payment_methods_insert_own
  on public.payment_methods for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy payment_methods_update_own
  on public.payment_methods for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy payment_methods_delete_own
  on public.payment_methods for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. transactions
-- ---------------------------------------------------------------------------
create policy transactions_select_own
  on public.transactions for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy transactions_insert_own
  on public.transactions for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy transactions_update_own
  on public.transactions for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy transactions_delete_own
  on public.transactions for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 6. budgets
-- ---------------------------------------------------------------------------
create policy budgets_select_own
  on public.budgets for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy budgets_insert_own
  on public.budgets for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy budgets_update_own
  on public.budgets for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy budgets_delete_own
  on public.budgets for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 7. food_details
-- ---------------------------------------------------------------------------
create policy food_details_select_own
  on public.food_details for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy food_details_insert_own
  on public.food_details for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy food_details_update_own
  on public.food_details for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy food_details_delete_own
  on public.food_details for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 8. receipts
-- ---------------------------------------------------------------------------
create policy receipts_select_own
  on public.receipts for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy receipts_insert_own
  on public.receipts for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy receipts_update_own
  on public.receipts for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy receipts_delete_own
  on public.receipts for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 9. recurring_transactions
-- ---------------------------------------------------------------------------
create policy recurring_transactions_select_own
  on public.recurring_transactions for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy recurring_transactions_insert_own
  on public.recurring_transactions for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy recurring_transactions_update_own
  on public.recurring_transactions for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy recurring_transactions_delete_own
  on public.recurring_transactions for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 10. notification_imports
-- ---------------------------------------------------------------------------
create policy notification_imports_select_own
  on public.notification_imports for select to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy notification_imports_insert_own
  on public.notification_imports for insert to authenticated
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy notification_imports_update_own
  on public.notification_imports for update to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()))
  with check ((select auth.uid()) is not null and user_id = (select auth.uid()));

create policy notification_imports_delete_own
  on public.notification_imports for delete to authenticated
  using ((select auth.uid()) is not null and user_id = (select auth.uid()));
