-- =============================================================================
-- MASTAR Migration 0008: Order courier tracking, stock restore guard,
-- public_reviews view (no customer_phone), and storage UPDATE policy hardening
-- =============================================================================
-- Idempotent migration targeting shared Supabase project svmmsqdthcalkuctnkbn.
-- Does NOT delete or mutate existing Mastar Store rows.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. ORDER COURIER TRACKING & STOCK-RESTORE GUARD COLUMNS
-- -----------------------------------------------------------------------------
alter table public.orders
  add column if not exists courier_provider text,
  add column if not exists consignment_id text,
  add column if not exists tracking_code text,
  add column if not exists dispatched_at timestamptz,
  add column if not exists stock_restored_at timestamptz;

create index if not exists idx_orders_store_tracking_code
  on public.orders (store_id, tracking_code)
  where tracking_code is not null;

-- -----------------------------------------------------------------------------
-- 2. PUBLIC REVIEWS VIEW (excludes customer_phone)
-- -----------------------------------------------------------------------------
-- Uses security_invoker = true so RLS on public.reviews is enforced.
-- Note: anon SELECT on public.reviews is intentionally retained until
-- storefront direct reads migrate from .from('reviews').select('*') to
-- public.public_reviews or /api/reviews.
create or replace view public.public_reviews
with (security_invoker = true)
as
select
  id,
  store_id,
  product_id,
  product_title,
  product_name,
  product_image,
  order_id,
  customer_id,
  customer_name,
  rating,
  comment,
  media_urls,
  seller_reply,
  seller_reply_date,
  replied_at,
  hidden_from_seller,
  created_at,
  updated_at
from public.reviews;

grant select on public.public_reviews to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. TIGHTEN STORAGE UPDATE POLICIES (review-media & return-proofs)
-- -----------------------------------------------------------------------------
-- Storefront uploads use upsert: false (INSERT only). Restrict UPDATE strictly
-- to authenticated store owners scoped to their own store folder.
drop policy if exists "public_update_review_media" on storage.objects;
drop policy if exists "seller_update_review_media" on storage.objects;
create policy "seller_update_review_media" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'review-media'
    and exists (
      select 1 from public.stores s
      where s.id::text = (storage.foldername(name))[1]
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'review-media'
    and exists (
      select 1 from public.stores s
      where s.id::text = (storage.foldername(name))[1]
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  );

drop policy if exists "public_update_return_proofs" on storage.objects;
drop policy if exists "seller_update_return_proofs" on storage.objects;
create policy "seller_update_return_proofs" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'return-proofs'
    and exists (
      select 1 from public.stores s
      where s.id::text = (storage.foldername(name))[1]
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  )
  with check (
    bucket_id = 'return-proofs'
    and exists (
      select 1 from public.stores s
      where s.id::text = (storage.foldername(name))[1]
        and coalesce(s.owner_id, s.user_id) = (select auth.uid())
    )
  );

-- -----------------------------------------------------------------------------
-- 4. SUPPORT BOTH `sub_variants.options` AND `sub_options` IN VARIANT STOCK RPC
-- -----------------------------------------------------------------------------
-- Storefront seeds / legacy products nest child options under
-- `option.sub_variants.options`, while mastar-web-seller stores them under
-- `option.sub_options` (array). Upgrading resolve_variant_stock_path keeps
-- apply_order_stock_deltas_atomic accurate for both schemas.
create or replace function public.resolve_variant_stock_path(
  p_tree jsonb,
  p_path text[]
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_tree jsonb := p_tree;
  v_options jsonb;
  v_options_path text[];
  v_target_id text;
  v_opt jsonb;
  v_idx integer;
  v_matched_idx integer;
  v_matched_opt jsonb;
  v_raw_stock jsonb;
  v_stock_text text;
  v_last_stock numeric := null;
  v_last_stock_path text[] := null;
  v_sub jsonb;
  v_sub_text text;
  v_sub_path text[];
  v_sub_opt_arr jsonb;
  v_sub_opt_text text;
begin
  if v_tree is not null and jsonb_typeof(v_tree) = 'string' then
    begin
      v_tree := trim(v_tree #>> '{}')::jsonb;
    exception when others then
      return jsonb_build_object('found', false, 'tree', p_tree);
    end;
  end if;

  if v_tree is null or jsonb_typeof(v_tree) <> 'object'
     or p_path is null or array_length(p_path, 1) is null then
    return jsonb_build_object('found', false, 'tree', v_tree);
  end if;

  v_options := v_tree->'options';
  v_options_path := array['options'];

  foreach v_target_id in array p_path loop
    v_target_id := trim(coalesce(v_target_id, ''));
    if v_target_id = '' then
      exit;
    end if;

    if v_options is null or jsonb_typeof(v_options) <> 'array' then
      exit;
    end if;

    v_matched_idx := null;
    v_matched_opt := null;
    for v_idx in 0 .. (jsonb_array_length(v_options) - 1) loop
      v_opt := v_options->v_idx;
      if jsonb_typeof(v_opt) = 'object'
         and trim(coalesce(v_opt->>'id', '')) = v_target_id then
        v_matched_idx := v_idx;
        v_matched_opt := v_opt;
        exit;
      end if;
    end loop;

    if v_matched_idx is null then
      exit;
    end if;

    v_raw_stock := v_matched_opt->'stock';
    if v_raw_stock is not null then
      if jsonb_typeof(v_raw_stock) = 'number' then
        v_last_stock := (v_raw_stock::text)::numeric;
        v_last_stock_path := v_options_path || array[v_matched_idx::text, 'stock'];
      elsif jsonb_typeof(v_raw_stock) = 'string' then
        v_stock_text := trim(v_matched_opt->>'stock');
        if v_stock_text ~ '^-?[0-9]+(\.[0-9]+)?$' then
          v_last_stock := v_stock_text::numeric;
          v_last_stock_path := v_options_path || array[v_matched_idx::text, 'stock'];
        end if;
      end if;
    end if;

    -- Advance into either `sub_variants.options` (object) or `sub_options` (array)
    v_sub := v_matched_opt->'sub_variants';
    v_sub_path := v_options_path || array[v_matched_idx::text, 'sub_variants'];
    if v_sub is not null and jsonb_typeof(v_sub) = 'string' then
      v_sub_text := trim(v_matched_opt->>'sub_variants');
      begin
        v_sub := v_sub_text::jsonb;
        if jsonb_typeof(v_sub) = 'object' then
          v_tree := jsonb_set(v_tree, v_sub_path, v_sub, false);
        else
          v_sub := null;
        end if;
      exception when others then
        v_sub := null;
      end;
    end if;

    if v_sub is not null and jsonb_typeof(v_sub) = 'object'
       and jsonb_typeof(v_sub->'options') = 'array' then
      v_options := v_sub->'options';
      v_options_path := v_sub_path || array['options'];
    else
      v_sub_opt_arr := v_matched_opt->'sub_options';
      v_sub_path := v_options_path || array[v_matched_idx::text, 'sub_options'];
      if v_sub_opt_arr is not null and jsonb_typeof(v_sub_opt_arr) = 'string' then
        v_sub_opt_text := trim(v_matched_opt->>'sub_options');
        begin
          v_sub_opt_arr := v_sub_opt_text::jsonb;
          if jsonb_typeof(v_sub_opt_arr) = 'array' then
            v_tree := jsonb_set(v_tree, v_sub_path, v_sub_opt_arr, false);
          else
            v_sub_opt_arr := null;
          end if;
        exception when others then
          v_sub_opt_arr := null;
        end;
      end if;

      if v_sub_opt_arr is not null and jsonb_typeof(v_sub_opt_arr) = 'array' then
        v_options := v_sub_opt_arr;
        v_options_path := v_sub_path;
      else
        v_options := null;
      end if;
    end if;
  end loop;

  if v_last_stock_path is null then
    return jsonb_build_object('found', false, 'tree', v_tree);
  end if;

  return jsonb_build_object(
    'found', true,
    'stock', v_last_stock,
    'stock_path', to_jsonb(v_last_stock_path),
    'tree', v_tree
  );
end;
$$;
