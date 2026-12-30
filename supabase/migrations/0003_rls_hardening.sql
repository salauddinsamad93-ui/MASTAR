-- =============================================================================
-- MASTAR RLS Hardening Migration (0003_rls_hardening.sql)
-- =============================================================================
-- WARNING — READ BEFORE RUNNING AGAINST LIVE DATABASE:
--   1. Configure SUPABASE_SERVICE_ROLE_KEY in Sellora_v1/.env FIRST and restart
--      the storefront server. Once this migration runs, anonymous browser/anon-key
--      access to orders, return_requests, store_customers, store_messages,
--      store_notifications, notifications, subscription_requests, and
--      platform_support_messages is revoked; the Express server MUST run with
--      SUPABASE_SERVICE_ROLE_KEY to mediate storefront requests.
--   2. Verify EVERY live row in public.stores has a valid owner_id or user_id:
--        select id, name, owner_id, user_id
--        from public.stores
--        where coalesce(owner_id, user_id) is null;
--      Any store row with NULL owner_id and NULL user_id will be inaccessible
--      to sellers under the owner-only RLS policies below.
--   3. Do NOT execute this migration blindly — take a backup / snapshot first
--      and test storefront checkout, order tracking, returns, and seller
--      dashboard flows immediately after applying.
--   4. The `supabase_realtime` publication created in 0001_initial_schema.sql
--      is intentionally kept intact by this migration.
-- =============================================================================

-- Ensure RLS remains enabled on all hardened tables
alter table public.orders enable row level security;
alter table public.return_requests enable row level security;
alter table public.store_customers enable row level security;
alter table public.store_messages enable row level security;
alter table public.store_notifications enable row level security;
alter table public.notifications enable row level security;
alter table public.subscription_requests enable row level security;
alter table public.platform_support_messages enable row level security;

-- =============================================================================
-- 1. DROP BROAD anon/authenticated POLICIES (15 policies from 0001_initial_schema.sql)
-- =============================================================================

-- orders (3)
drop policy if exists "orders_select_storefront_and_seller" on public.orders;
drop policy if exists "orders_insert_storefront_and_seller" on public.orders;
drop policy if exists "orders_update_storefront_and_seller" on public.orders;

-- return_requests (3)
drop policy if exists "return_requests_select" on public.return_requests;
drop policy if exists "return_requests_insert" on public.return_requests;
drop policy if exists "return_requests_update" on public.return_requests;

-- store_customers (3)
drop policy if exists "store_customers_select" on public.store_customers;
drop policy if exists "store_customers_insert" on public.store_customers;
drop policy if exists "store_customers_update" on public.store_customers;

-- store_messages (3)
drop policy if exists "store_messages_select" on public.store_messages;
drop policy if exists "store_messages_insert" on public.store_messages;
drop policy if exists "store_messages_update" on public.store_messages;

-- store_notifications (3)
drop policy if exists "store_notifications_select" on public.store_notifications;
drop policy if exists "store_notifications_insert" on public.store_notifications;
drop policy if exists "store_notifications_update" on public.store_notifications;

-- =============================================================================
-- 2. REPLACE WITH STRICT authenticated OWNER-ONLY POLICIES
--    Matches existing DELETE predicate:
--      exists (
--        select 1 from public.stores s
--        where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
--      )
-- =============================================================================

-- -----------------------------------------------------------------------------
-- orders (owner-only SELECT / INSERT / UPDATE; DELETE policy already owner-only)
-- -----------------------------------------------------------------------------
drop policy if exists "orders_owner_select" on public.orders;
create policy "orders_owner_select" on public.orders
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "orders_owner_insert" on public.orders;
create policy "orders_owner_insert" on public.orders
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "orders_owner_update" on public.orders;
create policy "orders_owner_update" on public.orders
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- return_requests (owner-only SELECT / INSERT / UPDATE; DELETE policy already owner-only)
-- -----------------------------------------------------------------------------
drop policy if exists "return_requests_owner_select" on public.return_requests;
create policy "return_requests_owner_select" on public.return_requests
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "return_requests_owner_insert" on public.return_requests;
create policy "return_requests_owner_insert" on public.return_requests
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "return_requests_owner_update" on public.return_requests;
create policy "return_requests_owner_update" on public.return_requests
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- store_customers (owner-only SELECT / INSERT / UPDATE; DELETE policy already owner-only)
-- -----------------------------------------------------------------------------
drop policy if exists "store_customers_owner_select" on public.store_customers;
create policy "store_customers_owner_select" on public.store_customers
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "store_customers_owner_insert" on public.store_customers;
create policy "store_customers_owner_insert" on public.store_customers
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "store_customers_owner_update" on public.store_customers;
create policy "store_customers_owner_update" on public.store_customers
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- store_messages (owner-only SELECT / INSERT / UPDATE; DELETE policy already owner-only)
-- -----------------------------------------------------------------------------
drop policy if exists "store_messages_owner_select" on public.store_messages;
create policy "store_messages_owner_select" on public.store_messages
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "store_messages_owner_insert" on public.store_messages;
create policy "store_messages_owner_insert" on public.store_messages
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "store_messages_owner_update" on public.store_messages;
create policy "store_messages_owner_update" on public.store_messages
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- store_notifications (owner-only SELECT / INSERT / UPDATE; DELETE policy already owner-only)
-- -----------------------------------------------------------------------------
drop policy if exists "store_notifications_owner_select" on public.store_notifications;
create policy "store_notifications_owner_select" on public.store_notifications
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "store_notifications_owner_insert" on public.store_notifications;
create policy "store_notifications_owner_insert" on public.store_notifications
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "store_notifications_owner_update" on public.store_notifications;
create policy "store_notifications_owner_update" on public.store_notifications
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- =============================================================================
-- 3. REVOKE ANON TABLE PRIVILEGES ON SENSITIVE TABLES
--    (`service_role` retains full access; `authenticated` remains RLS-scoped)
-- =============================================================================
revoke select, insert, update, delete on
  public.orders,
  public.return_requests,
  public.store_customers,
  public.store_messages,
  public.store_notifications,
  public.notifications,
  public.subscription_requests,
  public.platform_support_messages
from anon;

-- =============================================================================
-- 4. ENSURE return-proofs STORAGE BUCKET & MATCHING POLICIES (IDEMPOTENT)
--    Matches 0001_initial_schema.sql's `review-media` pattern so existing
--    getPublicUrl() uploads continue to work until migrated to signed URLs.
-- =============================================================================
insert into storage.buckets (id, name, public)
values ('return-proofs', 'return-proofs', true)
on conflict (id) do nothing;

drop policy if exists "public_read_return_proofs" on storage.objects;
create policy "public_read_return_proofs" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'return-proofs');

drop policy if exists "public_upload_return_proofs" on storage.objects;
create policy "public_upload_return_proofs" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'return-proofs');

drop policy if exists "public_update_return_proofs" on storage.objects;
create policy "public_update_return_proofs" on storage.objects
  for update to anon, authenticated
  using (bucket_id = 'return-proofs')
  with check (bucket_id = 'return-proofs');

drop policy if exists "seller_delete_return_proofs" on storage.objects;
create policy "seller_delete_return_proofs" on storage.objects
  for delete to authenticated
  using (bucket_id = 'return-proofs');

-- Note: `supabase_realtime` publication entries from 0001_initial_schema.sql
-- (stores, orders, store_messages, store_notifications, notifications,
-- return_requests, reviews) are intentionally preserved unchanged.
