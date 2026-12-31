-- =============================================================================
-- MASTAR Migration 0007: Harden reviews, promo_codes & storage.objects listing
-- =============================================================================
-- PREREQUISITES:
--   - Migrations 0001–0006 applied.
--   - SUPABASE_SERVICE_ROLE_KEY configured in Express server env (mastar/.env
--     and Render) so server-side /api/reviews and /api/promo/validate continue
--     working after revoking anon write/read access below.
--
-- COMPATIBILITY CHECK (verified against mastar/src, mastar/server.ts, and
-- mastar-web-seller/src):
--   1. public.reviews:
--      - Storefront reads reviews via `anon` SELECT (`fetchReviewsFromSupabase`)
--        and writes strictly through Express `/api/reviews` (service_role).
--      - Seller dashboard (authenticated owner) reads, inserts (manual/demo
--        reviews), updates (replies / hidden_from_seller), and deletes reviews
--        for their own store.
--      -> Drops anon INSERT/UPDATE policies, restricts INSERT/UPDATE to
--         authenticated store owners, revokes anon INSERT/UPDATE/DELETE, and
--         keeps public SELECT so storefront reviews keep working.
--   2. public.promo_codes:
--      - Storefront validates promo codes strictly through Express
--        `/api/promo/validate` (service_role).
--      - Seller dashboard (authenticated owner) reads/manages promo codes for
--        their own store.
--      -> Drops anon SELECT policy, replaces with owner-only authenticated
--         SELECT, and revokes all table privileges from anon.
--   3. storage.objects:
--      - All 4 buckets (`store-assets`, `product-images`, `review-media`,
--        `return-proofs`) are `public = true`, so public CDN URLs
--        (`/storage/v1/object/public/<bucket>/<path>`) work WITHOUT an `anon`
--        SELECT policy on `storage.objects`.
--      - Neither `mastar` nor `mastar-web-seller` calls `.list()` on storage.
--      - Storefront uploads to `review-media` and `return-proofs` with
--        `upsert: false` (INSERT only, no SELECT required).
--      - Seller dashboard uses `upsert: true` on `store-assets` /
--        `product-images` (`${storeId}/...`, `avatars/${storeId}/...`,
--        `support/${storeId}/...`, `banners/${storeId}/...`) and `.remove()`
--        on owned store folders across buckets.
--      -> Drops broad anon SELECT policies (`public_read_mastar_buckets`,
--         `public_read_return_proofs`) and replaces them with owner-store
--         folder-scoped SELECT policies for `authenticated` sellers only.
--
-- RESIDUAL / FOLLOW-UP NOTES (intentionally NOT changed here to avoid
-- breaking current client flows):
--   - `public.reviews` still grants `anon` SELECT on all columns (including
--     `customer_phone`) because `mastar/src/lib/supabase.ts` uses `.select("*")`
--     when direct Supabase env is configured. Migrate that read to `/api/reviews`
--     or a `public_reviews` view (excluding `customer_phone`) before revoking
--     column-level SELECT.
--   - `public_update_review_media` and `public_update_return_proofs` remain
--     unchanged here; since storefront uploads use `upsert: false`, those
--     UPDATE policies can be restricted to `authenticated` store owners in a
--     follow-up migration after confirming no legacy client uses `upsert: true`.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. HARDEN public.reviews (remove anon INSERT/UPDATE; enforce owner checks)
-- -----------------------------------------------------------------------------
alter table public.reviews enable row level security;

drop policy if exists "reviews_public_insert" on public.reviews;
drop policy if exists "reviews_owner_insert" on public.reviews;
create policy "reviews_owner_insert" on public.reviews
  for insert to authenticated
  with check (
    rating between 1 and 5
    and exists (
      select 1 from public.stores s
      where s.id = store_id
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  );

drop policy if exists "reviews_public_update" on public.reviews;
drop policy if exists "reviews_owner_update" on public.reviews;
create policy "reviews_owner_update" on public.reviews
  for update to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = store_id
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.stores s
      where s.id = store_id
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  );

revoke insert, update, delete on table public.reviews from anon;
grant select on table public.reviews to anon;
grant select, insert, update, delete on table public.reviews to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. HARDEN public.promo_codes (revoke anon SELECT; owner-only authenticated)
-- -----------------------------------------------------------------------------
alter table public.promo_codes enable row level security;

drop policy if exists "promo_codes_public_select" on public.promo_codes;
drop policy if exists "promo_codes_owner_select" on public.promo_codes;
create policy "promo_codes_owner_select" on public.promo_codes
  for select to authenticated
  using (
    exists (
      select 1 from public.stores s
      where s.id = store_id
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  );

revoke select, insert, update, delete on table public.promo_codes from anon;
grant select, insert, update, delete on table public.promo_codes to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. HARDEN storage.objects LISTING (drop anon SELECT; owner-scoped seller SELECT)
-- -----------------------------------------------------------------------------
drop policy if exists "public_read_mastar_buckets" on storage.objects;
drop policy if exists "public_read_return_proofs" on storage.objects;

-- Authenticated sellers can SELECT objects only inside their own store folders
-- in store-assets / product-images (preserves upsert: true and remove()).
drop policy if exists "seller_read_store_product_assets" on storage.objects;
create policy "seller_read_store_product_assets" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('store-assets', 'product-images')
    and exists (
      select 1 from public.stores s
      where coalesce(s.owner_id, s.user_id) = (select auth.uid())
        and (
          (storage.foldername(name))[1] = s.id::text
          or (
            (storage.foldername(name))[1] in ('avatars', 'support', 'banners')
            and (storage.foldername(name))[2] = s.id::text
          )
        )
    )
  );

-- Authenticated sellers can SELECT objects only inside their own store folder
-- in review-media / return-proofs (preserves seller remove(); blocks anon &
-- cross-tenant directory listing).
drop policy if exists "seller_read_review_media_and_return_proofs" on storage.objects;
create policy "seller_read_review_media_and_return_proofs" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('review-media', 'return-proofs')
    and exists (
      select 1 from public.stores s
      where s.id::text = (storage.foldername(name))[1]
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  );
