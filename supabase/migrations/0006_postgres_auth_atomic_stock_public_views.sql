-- =============================================================================
-- MASTAR Migration 0006: Postgres Customer Auth & Guest Chat Threads,
--                        Atomic Stock-Decrement RPC, and Public Views
-- =============================================================================
-- PREREQUISITES BEFORE APPLYING TO LIVE DATABASE:
--   1. Configure SUPABASE_SERVICE_ROLE_KEY in Express server env (mastar/.env
--      and Render dashboard) so serverAuth.ts and server.ts can access the
--      locked-down auth/chat tables and full columns of stores/products/
--      landing_pages.
--   2. Set SESSION_SECRET explicitly in production (render.yaml already sets
--      generateValue: true) so sessions survive restarts without touching disk.
--   3. Deploy the updated mastar storefront code alongside this migration so
--      direct browser fallback queries read from public_stores,
--      public_products, and public_landing_pages.
--
-- WHAT THIS MIGRATION DOES (idempotent):
--   1. Creates public.customer_auth & public.guest_chat_threads (service_role
--      only, RLS enabled, zero anon/authenticated access) plus atomic helper
--      public.append_guest_chat_message_id().
--   2. Creates public.resolve_variant_stock_path() and
--      public.apply_order_stock_deltas_atomic() (SECURITY INVOKER, sorted
--      FOR UPDATE row locks) so concurrent checkouts for the last unit cannot
--      oversell or deadlock.
--   3. Revokes direct anon SELECT on sensitive columns of public.stores,
--      public.products, and public.landing_pages, grants anon column-level
--      SELECT on safe columns only, and exposes security_invoker = true views:
--      public.public_stores, public.public_products, public.public_landing_pages.
--      `authenticated` seller access and `service_role` server access are
--      completely unchanged.
-- =============================================================================

-- =============================================================================
-- 1. CUSTOMER AUTH & GUEST CHAT THREADS (moves serverAuth.ts off ephemeral disk)
-- =============================================================================

create table if not exists public.customer_auth (
  id text primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  full_name text not null,
  mobile text not null,
  email text not null,
  password_salt text not null,
  password_digest text not null,
  address jsonb not null default '{}'::jsonb,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_customer_auth_store_id
  on public.customer_auth(store_id);

create unique index if not exists idx_customer_auth_store_email
  on public.customer_auth(store_id, lower(email));

create unique index if not exists idx_customer_auth_store_mobile
  on public.customer_auth(store_id, mobile);

drop trigger if exists trg_customer_auth_updated_at on public.customer_auth;
create trigger trg_customer_auth_updated_at
  before update on public.customer_auth
  for each row execute function public.handle_updated_at();

alter table public.customer_auth enable row level security;
revoke all on table public.customer_auth from public, anon, authenticated;
grant select, insert, update, delete on table public.customer_auth to service_role;

create table if not exists public.guest_chat_threads (
  token text primary key,
  store_id uuid not null references public.stores(id) on delete cascade,
  phone text not null,
  message_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists idx_guest_chat_threads_store_id
  on public.guest_chat_threads(store_id);

create index if not exists idx_guest_chat_threads_expires_at
  on public.guest_chat_threads(expires_at);

alter table public.guest_chat_threads enable row level security;
revoke all on table public.guest_chat_threads from public, anon, authenticated;
grant select, insert, update, delete on table public.guest_chat_threads to service_role;

-- Atomically append a message ID to guest_chat_threads.message_ids (capped)
create or replace function public.append_guest_chat_message_id(
  p_token text,
  p_store_id uuid,
  p_message_id text,
  p_max_ids integer default 500
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_clean_id text := trim(coalesce(p_message_id, ''));
  v_cap integer := greatest(1, least(coalesce(p_max_ids, 500), 2000));
  v_ids jsonb;
  v_len integer;
begin
  if p_token is null or length(p_token) < 32 or p_store_id is null or v_clean_id = '' then
    return false;
  end if;

  select message_ids
    into v_ids
    from public.guest_chat_threads
   where token = p_token
     and store_id = p_store_id
     and expires_at > now()
   for update;

  if not found then
    return false;
  end if;

  if v_ids is null or jsonb_typeof(v_ids) <> 'array' then
    v_ids := '[]'::jsonb;
  end if;

  if not (v_ids ? v_clean_id) then
    v_ids := v_ids || jsonb_build_array(v_clean_id);
    v_len := jsonb_array_length(v_ids);
    if v_len > v_cap then
      select coalesce(jsonb_agg(elem order by ord), '[]'::jsonb)
        into v_ids
        from jsonb_array_elements(v_ids) with ordinality as t(elem, ord)
       where ord > (v_len - v_cap);
    end if;

    update public.guest_chat_threads
       set message_ids = v_ids
     where token = p_token
       and store_id = p_store_id;
  end if;

  return true;
end;
$$;

revoke all on function public.append_guest_chat_message_id(text, uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.append_guest_chat_message_id(text, uuid, text, integer)
  to service_role;

-- =============================================================================
-- 2. ATOMIC STOCK-DECREMENT / RESTORE RPC
--    Locks affected product rows in sorted product_id order (FOR UPDATE) to
--    prevent both overselling on the last unit and cross-cart deadlocks.
-- =============================================================================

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
  v_cur jsonb;
  v_cur_path text[] := array[]::text[];
  v_target_id text;
  v_options jsonb;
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

  v_cur := v_tree;

  foreach v_target_id in array p_path loop
    v_target_id := trim(coalesce(v_target_id, ''));
    if v_target_id = '' then
      exit;
    end if;

    if v_cur is null or jsonb_typeof(v_cur) <> 'object' then
      exit;
    end if;

    v_options := v_cur->'options';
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
        v_last_stock_path := v_cur_path || array['options', v_matched_idx::text, 'stock'];
      elsif jsonb_typeof(v_raw_stock) = 'string' then
        v_stock_text := trim(v_matched_opt->>'stock');
        if v_stock_text ~ '^-?[0-9]+(\.[0-9]+)?$' then
          v_last_stock := v_stock_text::numeric;
          v_last_stock_path := v_cur_path || array['options', v_matched_idx::text, 'stock'];
        end if;
      end if;
    end if;

    v_cur_path := v_cur_path || array['options', v_matched_idx::text, 'sub_variants'];
    v_sub := v_matched_opt->'sub_variants';

    if v_sub is null or jsonb_typeof(v_sub) = 'null' then
      v_cur := null;
    elsif jsonb_typeof(v_sub) = 'object' then
      v_cur := v_sub;
    elsif jsonb_typeof(v_sub) = 'string' then
      v_sub_text := trim(v_matched_opt->>'sub_variants');
      begin
        v_cur := v_sub_text::jsonb;
        if jsonb_typeof(v_cur) = 'object' then
          v_tree := jsonb_set(v_tree, v_cur_path, v_cur, false);
        else
          v_cur := null;
        end if;
      exception when others then
        v_cur := null;
      end;
    else
      v_cur := null;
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

create or replace function public.apply_order_stock_deltas_atomic(
  p_store_id uuid,
  p_items jsonb,
  p_direction text default 'decrement'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_dir text := lower(trim(coalesce(p_direction, '')));
  v_sign integer;
  v_elem jsonb;
  v_prod_id_text text;
  v_prod_uuid uuid;
  v_qty_raw text;
  v_qty_num numeric;
  v_qty bigint;
  v_vpath text[];
  v_vid_text text;
  v_norm_items jsonb := '[]'::jsonb;
  v_locked_ids uuid[];
  v_actually_locked uuid[];
  v_pid uuid;
  v_prod record;
  v_prod_status text;
  v_prod_title text;
  v_base_stock integer;
  v_base_needed bigint;
  v_total_qty bigint;
  v_res jsonb;
  v_tree jsonb;
  v_path_key text;
  v_path_arr text[];
  v_path_totals jsonb;
  v_path_stocks jsonb;
  v_path_needed bigint;
  v_avail numeric;
  v_updated jsonb := '[]'::jsonb;
  v_next_base_stock integer;
  v_next_sold_count integer;
  v_tree_changed boolean;
  v_kv record;
begin
  if p_store_id is null or v_dir not in ('decrement', 'restore') then
    return jsonb_build_object(
      'ok', false,
      'code', 'invalid_input',
      'error', 'Invalid store_id or stock adjustment direction.'
    );
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('ok', true, 'updated', '[]'::jsonb);
  end if;

  v_sign := case when v_dir = 'decrement' then -1 else 1 end;

  -- Normalize & validate incoming items array
  for v_elem in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_elem) <> 'object' then
      if v_dir = 'decrement' then
        return jsonb_build_object('ok', false, 'code', 'invalid_input', 'error', 'Order item must be an object.');
      end if;
      continue;
    end if;

    v_prod_id_text := trim(coalesce(v_elem->>'product_id', v_elem->>'id', ''));
    if v_prod_id_text = '' then
      if v_dir = 'decrement' then
        return jsonb_build_object('ok', false, 'code', 'invalid_input', 'error', 'Order item is missing product_id.');
      end if;
      continue;
    end if;

    begin
      v_prod_uuid := v_prod_id_text::uuid;
    exception when invalid_text_representation then
      if v_dir = 'decrement' then
        return jsonb_build_object('ok', false, 'code', 'not_found', 'product_id', v_prod_id_text, 'title', coalesce(nullif(trim(v_elem->>'title'), ''), v_prod_id_text));
      end if;
      continue;
    end;

    if not (v_elem ? 'quantity') then
      v_qty := 1;
    else
      v_qty_raw := nullif(trim(coalesce(v_elem->>'quantity', '')), '');
      if v_qty_raw is null or jsonb_typeof(v_elem->'quantity') not in ('number', 'string') then
        if v_dir = 'decrement' then
          return jsonb_build_object('ok', false, 'code', 'invalid_input', 'error', 'Order item quantity must be a valid positive number.');
        end if;
        continue;
      end if;
      if v_qty_raw !~ '^-?[0-9]+(\.[0-9]+)?$' then
        if v_dir = 'decrement' then
          return jsonb_build_object('ok', false, 'code', 'invalid_input', 'error', 'Order item quantity must be a valid positive number.');
        end if;
        continue;
      end if;
      v_qty_num := round(v_qty_raw::numeric);
      if v_qty_num < 1 or v_qty_num > 1000000 then
        if v_dir = 'decrement' then
          return jsonb_build_object('ok', false, 'code', 'invalid_input', 'error', 'Order item quantity is out of range.');
        end if;
        continue;
      end if;
      v_qty := v_qty_num::bigint;
    end if;

    -- Parse variant_path (array preferred, fallback to splitting variant_id on '__')
    v_vpath := array[]::text[];
    if jsonb_typeof(v_elem->'variant_path') = 'array' and jsonb_array_length(v_elem->'variant_path') > 0 then
      select coalesce(array_agg(trim(t.x) order by t.ord), array[]::text[])
        into v_vpath
        from jsonb_array_elements_text(v_elem->'variant_path') with ordinality as t(x, ord)
       where trim(t.x) <> '';
    else
      v_vid_text := trim(coalesce(v_elem->>'variant_id', ''));
      if v_vid_text <> '' then
        select coalesce(array_agg(trim(t.s) order by t.ord), array[]::text[])
          into v_vpath
          from unnest(string_to_array(v_vid_text, '__')) with ordinality as t(s, ord)
         where trim(t.s) <> '';
      end if;
    end if;

    v_norm_items := v_norm_items || jsonb_build_array(
      jsonb_build_object(
        'product_id', v_prod_uuid::text,
        'quantity', v_qty,
        'variant_path', to_jsonb(v_vpath),
        'title', coalesce(nullif(trim(v_elem->>'title'), ''), nullif(trim(v_elem->>'name'), ''), 'Product')
      )
    );
  end loop;

  if jsonb_array_length(v_norm_items) = 0 then
    return jsonb_build_object('ok', true, 'updated', '[]'::jsonb);
  end if;

  -- Sort distinct product IDs so concurrent multi-item carts lock in identical order
  select array_agg(distinct (item->>'product_id')::uuid order by (item->>'product_id')::uuid asc)
    into v_locked_ids
    from jsonb_array_elements(v_norm_items) as item;

  -- Lock ALL target product rows up front (prevents deadlocks).
  -- Under SECURITY INVOKER + RLS, SELECT ... FOR UPDATE also enforces the
  -- UPDATE policy and silently excludes rows the caller may not modify.
  select coalesce(array_agg(t.id order by t.id asc), array[]::uuid[])
    into v_actually_locked
    from (
      select p.id
        from public.products p
       where p.store_id = p_store_id
         and p.id = any(v_locked_ids)
       order by p.id asc
       for update
    ) t;

  -- Fail closed (with zero writes) if caller is unauthorized to update any existing target product
  foreach v_pid in array v_locked_ids loop
    if not (v_pid = any(v_actually_locked)) then
      if exists (
        select 1
          from public.products p
         where p.store_id = p_store_id
           and p.id = v_pid
      ) then
        return jsonb_build_object(
          'ok', false,
          'code', 'forbidden',
          'product_id', v_pid::text,
          'error', 'Not authorized to update stock for this store.'
        );
      end if;
    end if;
  end loop;

  -- Pass 1: Validate every product & aggregated stock before writing anything
  if v_dir = 'decrement' then
    foreach v_pid in array v_locked_ids loop
      select p.id, p.title, p.stock, p.sold_count, p.is_active, p.status, p.variants_tree
        into v_prod
        from public.products p
       where p.store_id = p_store_id
         and p.id = v_pid;

      if not found then
        select item->>'title' into v_prod_title
          from jsonb_array_elements(v_norm_items) as item
         where (item->>'product_id')::uuid = v_pid
         limit 1;
        return jsonb_build_object(
          'ok', false,
          'code', 'not_found',
          'product_id', v_pid::text,
          'title', coalesce(v_prod_title, 'Product')
        );
      end if;

      v_prod_title := coalesce(nullif(trim(v_prod.title), ''), 'Product');
      v_prod_status := lower(trim(coalesce(v_prod.status, 'active')));
      if v_prod.is_active is false
         or v_prod_status in ('archived', 'inactive', 'draft', 'deleted') then
        return jsonb_build_object(
          'ok', false,
          'code', 'inactive',
          'product_id', v_pid::text,
          'title', v_prod_title
        );
      end if;

      v_base_stock := coalesce(v_prod.stock, 0);
      v_base_needed := 0;
      v_tree := v_prod.variants_tree;
      v_path_totals := '{}'::jsonb;
      v_path_stocks := '{}'::jsonb;

      for v_elem in
        select value
          from jsonb_array_elements(v_norm_items)
         where (value->>'product_id')::uuid = v_pid
      loop
        v_qty := (v_elem->>'quantity')::bigint;
        select coalesce(array_agg(t.x order by t.ord), array[]::text[])
          into v_vpath
          from jsonb_array_elements_text(v_elem->'variant_path') with ordinality as t(x, ord);

        if array_length(v_vpath, 1) is not null and v_tree is not null then
          v_res := public.resolve_variant_stock_path(v_tree, v_vpath);
          if coalesce((v_res->>'found')::boolean, false) then
            v_tree := v_res->'tree';
            v_path_key := (v_res->'stock_path')::text;
            v_path_needed := coalesce((v_path_totals->>v_path_key)::bigint, 0) + v_qty;
            v_path_totals := jsonb_set(v_path_totals, array[v_path_key], to_jsonb(v_path_needed), true);
            v_path_stocks := jsonb_set(v_path_stocks, array[v_path_key], v_res->'stock', true);
            continue;
          end if;
        end if;

        v_base_needed := v_base_needed + v_qty;
      end loop;

      -- Check variant-level stock totals (handles duplicate lines & shared parent stock nodes)
      for v_kv in select key, value from jsonb_each_text(v_path_totals) loop
        v_avail := coalesce((v_path_stocks->>v_kv.key)::numeric, 0);
        v_path_needed := v_kv.value::bigint;
        if v_avail <= 0 or v_path_needed > v_avail then
          return jsonb_build_object(
            'ok', false,
            'code', 'insufficient_stock',
            'product_id', v_pid::text,
            'title', v_prod_title,
            'available', greatest(0, floor(v_avail)::integer),
            'requested', v_path_needed
          );
        end if;
      end loop;

      -- Check base stock total for non-variant-stocked items
      if v_base_needed > 0 and (v_base_stock <= 0 or v_base_needed > v_base_stock) then
        return jsonb_build_object(
          'ok', false,
          'code', 'insufficient_stock',
          'product_id', v_pid::text,
          'title', v_prod_title,
          'available', greatest(0, v_base_stock),
          'requested', v_base_needed
        );
      end if;
    end loop;
  end if;

  -- Pass 2: Apply updates atomically (subtransaction rolls back all writes on forbidden)
  begin
    foreach v_pid in array v_locked_ids loop
      select p.id, p.stock, p.sold_count, p.variants_tree
        into v_prod
        from public.products p
       where p.store_id = p_store_id
         and p.id = v_pid;

      if not found then
        continue;
      end if;

      v_total_qty := 0;
      v_tree := v_prod.variants_tree;
      v_tree_changed := false;

      for v_elem in
        select value
          from jsonb_array_elements(v_norm_items)
         where (value->>'product_id')::uuid = v_pid
      loop
        v_qty := (v_elem->>'quantity')::bigint;
        v_total_qty := v_total_qty + v_qty;

        select coalesce(array_agg(t.x order by t.ord), array[]::text[])
          into v_vpath
          from jsonb_array_elements_text(v_elem->'variant_path') with ordinality as t(x, ord);

        if array_length(v_vpath, 1) is not null and v_tree is not null then
          v_res := public.resolve_variant_stock_path(v_tree, v_vpath);
          if coalesce((v_res->>'found')::boolean, false) then
            v_tree := v_res->'tree';
            v_avail := coalesce((v_res->>'stock')::numeric, 0);
            select array_agg(t.x order by t.ord)
              into v_path_arr
              from jsonb_array_elements_text(v_res->'stock_path') with ordinality as t(x, ord);
            v_tree := jsonb_set(
              v_tree,
              v_path_arr,
              to_jsonb(greatest(0::bigint, least(2147483647::bigint, round(v_avail + (v_sign * v_qty))::bigint))::integer),
              false
            );
            v_tree_changed := true;
          end if;
        end if;
      end loop;

      v_next_base_stock := greatest(0::bigint, least(2147483647::bigint, coalesce(v_prod.stock, 0)::bigint + (v_sign * v_total_qty)))::integer;
      v_next_sold_count := greatest(0::bigint, least(2147483647::bigint, coalesce(v_prod.sold_count, 0)::bigint - (v_sign * v_total_qty)))::integer;

      update public.products
         set stock = v_next_base_stock,
             sold_count = v_next_sold_count,
             variants_tree = case when v_tree_changed then v_tree else variants_tree end
       where store_id = p_store_id
         and id = v_pid
       returning stock, sold_count
        into v_next_base_stock, v_next_sold_count;

      if not found then
        raise exception 'Not authorized to update stock for this store.' using errcode = '42501';
      end if;

      v_updated := v_updated || jsonb_build_array(
        jsonb_build_object(
          'product_id', v_pid::text,
          'stock', v_next_base_stock,
          'sold_count', v_next_sold_count
        )
      );
    end loop;
  exception when sqlstate '42501' then
    return jsonb_build_object(
      'ok', false,
      'code', 'forbidden',
      'error', 'Not authorized to update stock for this store.'
    );
  end;

  return jsonb_build_object('ok', true, 'updated', v_updated);
end;
$$;

revoke all on function public.resolve_variant_stock_path(jsonb, text[])
  from public, anon;
grant execute on function public.resolve_variant_stock_path(jsonb, text[])
  to authenticated, service_role;

revoke all on function public.apply_order_stock_deltas_atomic(uuid, jsonb, text)
  from public, anon;
grant execute on function public.apply_order_stock_deltas_atomic(uuid, jsonb, text)
  to authenticated, service_role;

-- =============================================================================
-- 3. COLUMN-LEVEL PUBLIC VIEWS ON stores, products, AND landing_pages
--    Blocks direct `anon` PostgREST queries for merchant/contact/cost/secret
--    columns while keeping `authenticated` seller access and `service_role`
--    server access completely intact.
--    Uses `security_invoker = true` (Postgres 15+) so RLS stays enforced and
--    Supabase advisors stay clean.
-- =============================================================================

-- Revoke broad anon table privileges on these three tables
revoke select, insert, update, delete on
  public.stores,
  public.products,
  public.landing_pages
from anon;

-- Grant anon SELECT strictly on safe public columns of public.stores
-- (Excludes: owner_id, user_id, owner_avatar_url, owner_name, owner_email,
--  owner_phone, owner_alt_phone, owner_division, owner_district, owner_address,
--  plan, account_tier, plan_name, subscription_expires_at, trial_ends_at,
--  terms_accepted, courier_config, payment_config, promo_codes)
grant select (
  id,
  name,
  slug,
  subdomain,
  tagline,
  category,
  custom_categories,
  is_active,
  status,
  logo_url,
  banner_url,
  banner_title,
  banner_subtitle,
  hero_banners,
  hero_banner_interval_sec,
  custom_sections,
  section_order,
  primary_color,
  custom_domain,
  theme,
  theme_id,
  announcement_text,
  announcement_bar,
  announcement_direction,
  auto_welcome_message,
  whatsapp_number,
  telegram_number,
  support_email,
  address,
  support_links,
  delivery_inside_dhaka,
  delivery_outside_dhaka,
  delivery_time_inside,
  delivery_time_outside,
  delivery_inside_days,
  delivery_outside_days,
  custom_delivery_areas,
  free_cancel_enabled,
  free_cancel_hours,
  cod_enabled,
  mobile_banking_enabled,
  mobile_banking_accounts,
  bank_payment_enabled,
  bank_accounts,
  advance_payment_enabled,
  advance_discount_type,
  advance_discount_amount,
  return_policy_enabled,
  custom_return_policy,
  custom_refund_policy,
  store_policies,
  store_pixel_id,
  tiktok_pixel_id,
  ga4_measurement_id,
  gtm_container_id,
  custom_pixel_code,
  created_at,
  updated_at
) on public.stores to anon;

-- Grant anon SELECT strictly on safe public columns of public.products
-- (Excludes: buying_price, cost_price, min_price)
grant select (
  id,
  store_id,
  title,
  slug,
  category,
  price,
  selling_price,
  original_price,
  stock,
  sold_count,
  status,
  is_active,
  sku,
  warranty,
  description,
  image_url,
  image,
  images,
  video_url,
  fb_video_url,
  is_flash_sale,
  free_delivery,
  variants,
  variants_tree,
  specs,
  extra_details,
  created_at,
  updated_at
) on public.products to anon;

-- Grant anon SELECT strictly on safe public columns of public.landing_pages
-- (Excludes: packages, which may embed buying_cost; Express /api/landing-page
--  returns sanitized packages using service_role)
grant select (
  id,
  store_id,
  product_id,
  slug,
  title,
  headline,
  subheadline,
  hero_image,
  video_url,
  accent_color,
  cta_text,
  countdown_mode,
  countdown_end_at,
  countdown_days,
  countdown_hours,
  countdown_minutes,
  show_countdown,
  benefits,
  faqs,
  fb_pixel_id,
  tiktok_pixel_id,
  ga4_measurement_id,
  gtm_container_id,
  custom_pixel_code,
  views_count,
  is_active,
  created_at,
  updated_at
) on public.landing_pages to anon;

create or replace view public.public_stores
with (security_invoker = true)
as
select
  id,
  name,
  slug,
  subdomain,
  tagline,
  category,
  custom_categories,
  is_active,
  status,
  logo_url,
  banner_url,
  banner_title,
  banner_subtitle,
  hero_banners,
  hero_banner_interval_sec,
  custom_sections,
  section_order,
  primary_color,
  custom_domain,
  theme,
  theme_id,
  announcement_text,
  announcement_bar,
  announcement_direction,
  auto_welcome_message,
  whatsapp_number,
  telegram_number,
  support_email,
  address,
  support_links,
  delivery_inside_dhaka,
  delivery_outside_dhaka,
  delivery_time_inside,
  delivery_time_outside,
  delivery_inside_days,
  delivery_outside_days,
  custom_delivery_areas,
  free_cancel_enabled,
  free_cancel_hours,
  cod_enabled,
  mobile_banking_enabled,
  mobile_banking_accounts,
  bank_payment_enabled,
  bank_accounts,
  advance_payment_enabled,
  advance_discount_type,
  advance_discount_amount,
  return_policy_enabled,
  custom_return_policy,
  custom_refund_policy,
  store_policies,
  store_pixel_id,
  tiktok_pixel_id,
  ga4_measurement_id,
  gtm_container_id,
  custom_pixel_code,
  created_at,
  updated_at
from public.stores
where is_active = true;

create or replace view public.public_products
with (security_invoker = true)
as
select
  id,
  store_id,
  title,
  slug,
  category,
  price,
  selling_price,
  original_price,
  stock,
  sold_count,
  status,
  is_active,
  sku,
  warranty,
  description,
  image_url,
  image,
  images,
  video_url,
  fb_video_url,
  is_flash_sale,
  free_delivery,
  variants,
  variants_tree,
  specs,
  extra_details,
  created_at,
  updated_at
from public.products
where is_active = true
  and lower(trim(coalesce(status, 'active'))) not in ('archived', 'inactive', 'draft', 'deleted');

create or replace view public.public_landing_pages
with (security_invoker = true)
as
select
  id,
  store_id,
  product_id,
  slug,
  title,
  headline,
  subheadline,
  hero_image,
  video_url,
  accent_color,
  cta_text,
  countdown_mode,
  countdown_end_at,
  countdown_days,
  countdown_hours,
  countdown_minutes,
  show_countdown,
  benefits,
  faqs,
  fb_pixel_id,
  tiktok_pixel_id,
  ga4_measurement_id,
  gtm_container_id,
  custom_pixel_code,
  views_count,
  is_active,
  created_at,
  updated_at
from public.landing_pages
where is_active = true;

grant select on
  public.public_stores,
  public.public_products,
  public.public_landing_pages
to anon, authenticated, service_role;
