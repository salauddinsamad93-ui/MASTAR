-- =============================================================================
-- MASTAR Schema Fixes, RPCs & Realtime Migration (0005_fixes_and_optional_hardening.sql)
-- =============================================================================
-- SAFE TO APPLY BEFORE SUPABASE_SERVICE_ROLE_KEY IS CONFIGURED:
--   All DDL statements below are additive and idempotent. They do NOT revoke
--   anon privileges or break live storefront/seller apps running with the anon key.
--
-- MANUAL SECURITY HARDENING CHECKLIST (apply AFTER configuring
-- SUPABASE_SERVICE_ROLE_KEY in mastar/.env and deploying Render env vars):
--   1. Apply supabase/migrations/0003_rls_hardening.sql (revokes anon access
--      to orders, return_requests, store_customers, store_messages,
--      store_notifications, notifications, subscription_requests,
--      platform_support_messages).
--   2. Storage bucket directory listing hardening:
--      Public bucket URLs (/storage/v1/object/public/...) work via the CDN
--      WITHOUT an `anon` SELECT policy on `storage.objects`! Anon SELECT on
--      `storage.objects` allows listing every file path in the bucket.
--      Once authenticated seller uploads use signed/owner paths and return-proofs
--      uses signed URLs or server proxy, drop broad anon SELECT policies:
--        drop policy if exists "public_read_mastar_buckets" on storage.objects;
--        drop policy if exists "public_read_return_proofs" on storage.objects;
--      And replace with owner-only SELECT for authenticated sellers where listing
--      is needed (e.g., folder prefix matches store_id).
--   3. Sensitive column exposure on `stores`, `products`, `landing_pages`:
--      Consider exposing public storefront views (security_invoker = false or
--      explicit column lists) or revoking column SELECT from `anon` for:
--        - public.stores: owner_email, owner_phone, owner_alt_phone,
--          owner_address, courier_config, payment_config (raw gateway keys / blocked_phones)
--        - public.products: buying_price, cost_price, min_price
--        - public.landing_pages: strip packages[].buying_cost server-side
--      Note: Express server.ts already strips these in /api/storefront,
--      /api/landing-page, /api/orders, and /api/orders/track.
--   4. Ephemeral filesystem warning (`render.yaml` plan: free):
--      mastar/serverAuth.ts persists customer accounts, guest chat threads, and
--      session_secret under DATA_DIR (.data/). On Render free plan without a
--      persistent disk, restarts wipe .data/. Set SESSION_SECRET explicitly and
--      attach a persistent disk at DATA_DIR (or migrate customer auth/sessions
--      to Supabase Auth / Postgres table) before production launch.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ADD MISSING OPTIONAL COLUMNS ON public.orders (IDEMPOTENT)
-- -----------------------------------------------------------------------------
alter table public.orders
  add column if not exists promo_discount numeric(12,2) default 0;

alter table public.orders
  add column if not exists landing_package_price numeric(12,2);

alter table public.orders
  add column if not exists cancelled_at timestamptz;

alter table public.orders
  add column if not exists sender_bank text;

alter table public.orders
  add column if not exists sender_account_last4 text;

-- -----------------------------------------------------------------------------
-- 2. ATOMIC RPCs (SECURITY DEFINER with fixed empty search_path)
-- -----------------------------------------------------------------------------

-- Atomically increment promo code usage counters (`used_count` & `usage_count`)
create or replace function public.increment_promo_used_count(promo_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  update public.promo_codes
  set
    used_count = coalesce(used_count, 0) + 1,
    usage_count = coalesce(usage_count, 0) + 1
  where id = promo_id
  returning used_count into new_count;

  return coalesce(new_count, 0);
end;
$$;

-- Atomically increment landing page views counter
create or replace function public.increment_landing_page_views(page_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_views integer;
begin
  update public.landing_pages
  set views_count = coalesce(views_count, 0) + 1
  where id = page_id
  returning views_count into new_views;

  return coalesce(new_views, 0);
end;
$$;

-- SECURITY NOTE:
--   Because these functions are SECURITY DEFINER, granting EXECUTE to `anon`
--   allows unauthenticated callers to invoke them directly via PostgREST (which
--   could exhaust promo usage limits or inflate view counts). Keep the `anon` /
--   `authenticated` grants ONLY while running without SUPABASE_SERVICE_ROLE_KEY.
--   Once SUPABASE_SERVICE_ROLE_KEY is configured and all storefront writes go
--   through Express server.ts, revoke execute from `anon` and `authenticated`:
--     revoke execute on function public.increment_promo_used_count(uuid) from anon, authenticated;
--     revoke execute on function public.increment_landing_page_views(uuid) from anon, authenticated;
revoke all on function public.increment_promo_used_count(uuid) from public;
revoke all on function public.increment_landing_page_views(uuid) from public;
grant execute on function public.increment_promo_used_count(uuid) to anon, authenticated, service_role;
grant execute on function public.increment_landing_page_views(uuid) to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. ADD REMAINING TABLES TO supabase_realtime PUBLICATION (IDEMPOTENT)
-- -----------------------------------------------------------------------------
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'stores',
    'orders',
    'store_messages',
    'store_notifications',
    'notifications',
    'return_requests',
    'reviews',
    'landing_pages',
    'platform_support_messages',
    'products',
    'banners',
    'promo_codes',
    'subscription_requests'
  ] loop
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;
