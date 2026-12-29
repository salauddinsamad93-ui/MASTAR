-- =============================================================================
-- MASTAR (Vexiso Seller Admin Panel + Sellora Storefront)
-- Initial Supabase PostgreSQL Schema, RLS Policies, Storage Buckets & Seed Data
-- =============================================================================
-- Generated from:
--   - vexiso-seller/src/lib/supabase.ts & src/types/vexiso.ts
--   - Sellora_v1/src/lib/supabase.ts, src/types/store.ts & server.ts
--
-- SECURITY NOTE:
--   Sellora_v1 currently performs buyer checkout, order lookup, reviews,
--   returns, customer directory upsert, and chat directly from the browser
--   without Supabase Auth for buyers. Those policies are scoped to `anon` and
--   `authenticated` so the cloned apps work out of the box. Before going live
--   in production, move buyer PII/order writes behind Supabase Auth or verified
--   server-side endpoints (Express / Edge Functions) and restrict `anon` access.
-- =============================================================================

create extension if not exists pgcrypto;

-- Helper: updated_at trigger
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- =============================================================================
-- 1. STORES
-- =============================================================================
create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  slug text,
  subdomain text unique not null,
  tagline text,
  category text not null default 'General',
  custom_categories jsonb default '[]'::jsonb,
  plan text not null default 'starter',
  account_tier text,
  plan_name text,
  subscription_expires_at timestamptz,
  trial_ends_at timestamptz,
  terms_accepted boolean not null default false,
  is_active boolean not null default true,
  status text not null default 'active',

  -- Branding & Design
  logo_url text,
  banner_url text,
  banner_title text,
  banner_subtitle text,
  hero_banners jsonb default '[]'::jsonb,
  hero_banner_interval_sec integer default 5,
  custom_sections jsonb default '[]'::jsonb,
  section_order jsonb default '[]'::jsonb,
  primary_color text default '#0F766E',
  custom_domain text,
  theme text default 'vexiso_commerce_v1',
  theme_id text default 'vexiso_commerce_v1',
  announcement_text text default '',
  announcement_bar text default '',
  announcement_direction text default 'static',
  auto_welcome_message text default '',

  -- Contact & Support
  whatsapp_number text,
  telegram_number text,
  support_email text,
  address text,
  support_links jsonb default '{}'::jsonb,

  -- Delivery Settings
  delivery_inside_dhaka numeric(12,2) default 60,
  delivery_outside_dhaka numeric(12,2) default 120,
  delivery_time_inside text default '',
  delivery_time_outside text default '',
  delivery_inside_days text default '',
  delivery_outside_days text default '',
  custom_delivery_areas jsonb default '[]'::jsonb,
  free_cancel_enabled boolean default true,
  free_cancel_hours integer default 12,

  -- Payment Settings
  cod_enabled boolean default true,
  mobile_banking_enabled boolean default false,
  mobile_banking_accounts jsonb default '[]'::jsonb,
  bank_payment_enabled boolean default false,
  bank_accounts jsonb default '[]'::jsonb,
  advance_payment_enabled boolean default false,
  advance_discount_type text default 'fixed',
  advance_discount_amount numeric(12,2) default 0,
  payment_config jsonb default '{}'::jsonb,
  courier_config jsonb default '{}'::jsonb,

  -- Policies & Promo fallback
  return_policy_enabled boolean default false,
  custom_return_policy text default '',
  custom_refund_policy text default '',
  store_policies jsonb default '{}'::jsonb,
  promo_codes jsonb default '[]'::jsonb,

  -- Tracking / Pixels
  store_pixel_id text default '',
  tiktok_pixel_id text default '',
  ga4_measurement_id text default '',
  gtm_container_id text default '',
  custom_pixel_code text default '',

  -- Seller Profile Metadata
  owner_avatar_url text,
  owner_name text,
  owner_email text,
  owner_phone text,
  owner_alt_phone text,
  owner_division text,
  owner_district text,
  owner_address text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_stores_owner_id on public.stores(owner_id);
create index if not exists idx_stores_user_id on public.stores(user_id);
create index if not exists idx_stores_slug on public.stores(slug);
create index if not exists idx_stores_subdomain on public.stores(subdomain);

drop trigger if exists trg_stores_updated_at on public.stores;
create trigger trg_stores_updated_at
  before update on public.stores
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 2. PRODUCTS
-- =============================================================================
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  title text not null,
  slug text,
  category text not null default 'General',
  price numeric(12,2) not null default 0,
  selling_price numeric(12,2) not null default 0,
  original_price numeric(12,2),
  buying_price numeric(12,2),
  cost_price numeric(12,2),
  min_price numeric(12,2),
  stock integer not null default 0,
  sold_count integer not null default 0,
  status text not null default 'active',
  is_active boolean not null default true,
  sku text,
  warranty text,
  description text,
  image_url text,
  image text,
  images jsonb default '[]'::jsonb,
  video_url text,
  fb_video_url text,
  is_flash_sale boolean not null default false,
  free_delivery boolean not null default false,
  variants jsonb default '{"colors":[],"sizes":[]}'::jsonb,
  variants_tree jsonb,
  specs jsonb default '[]'::jsonb,
  extra_details jsonb default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_store_id on public.products(store_id);
create index if not exists idx_products_store_created on public.products(store_id, created_at desc);
create index if not exists idx_products_category on public.products(store_id, category);

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 3. ORDERS
-- =============================================================================
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  order_code text,
  order_number text,
  order_source text default 'online',
  customer_id text,
  customer_name text not null,
  customer_phone text,
  customer_email text,
  division text,
  district text,
  upazila text,
  delivery_division text,
  delivery_district text,
  delivery_upazila text,
  delivery_zone_label text,
  address_detail text,
  delivery_address jsonb,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric(12,2) not null default 0,
  delivery_charge numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  discount_percent numeric(6,2),
  tax_amount numeric(12,2) not null default 0,
  vat_percent numeric(6,2),
  vat_amount numeric(12,2) not null default 0,
  paid_amount numeric(12,2),
  due_amount numeric(12,2),
  grand_total numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  payment_method text not null default 'COD',
  payment_status text,
  payment_category text,
  payment_provider text,
  trx_id text,
  sender_phone text,
  notes text,
  seller_notes text,
  promo_code text,
  landing_page_id uuid,
  landing_package_qty integer,
  landing_package_name text,
  landing_page_hero_image text,
  package_qty integer,
  package_name text,
  package_discount numeric(12,2),
  real_unit_price numeric(12,2),
  status text not null default 'pending_12h',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_store_id on public.orders(store_id);
create index if not exists idx_orders_store_created on public.orders(store_id, created_at desc);
create index if not exists idx_orders_order_code on public.orders(order_code);
create index if not exists idx_orders_customer_phone on public.orders(store_id, customer_phone);

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 4. LANDING PAGES
-- =============================================================================
create table if not exists public.landing_pages (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  slug text not null,
  title text not null default 'Untitled Landing Page',
  headline text not null default '',
  subheadline text not null default '',
  hero_image text,
  video_url text,
  accent_color text not null default '#0F766E',
  cta_text text not null default 'অর্ডার করতে চাই',
  countdown_mode text not null default 'duration',
  countdown_end_at timestamptz,
  countdown_days integer not null default 0,
  countdown_hours integer not null default 0,
  countdown_minutes integer not null default 30,
  show_countdown boolean not null default true,
  benefits jsonb default '[]'::jsonb,
  packages jsonb default '[]'::jsonb,
  faqs jsonb default '[]'::jsonb,
  fb_pixel_id text,
  tiktok_pixel_id text,
  ga4_measurement_id text,
  gtm_container_id text,
  custom_pixel_code text,
  views_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, slug)
);

create index if not exists idx_landing_pages_store_id on public.landing_pages(store_id);
create index if not exists idx_landing_pages_product_id on public.landing_pages(product_id);

drop trigger if exists trg_landing_pages_updated_at on public.landing_pages;
create trigger trg_landing_pages_updated_at
  before update on public.landing_pages
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 5. REVIEWS
-- =============================================================================
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  product_title text,
  product_name text,
  product_image text,
  order_id text,
  customer_id text,
  customer_phone text,
  customer_name text not null,
  rating integer not null check (rating >= 1 and rating <= 5),
  comment text not null default '',
  media_urls jsonb default '[]'::jsonb,
  seller_reply text,
  seller_reply_date timestamptz,
  replied_at timestamptz,
  hidden_from_seller boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reviews_store_id on public.reviews(store_id);
create index if not exists idx_reviews_product_id on public.reviews(product_id);
create index if not exists idx_reviews_store_created on public.reviews(store_id, created_at desc);

drop trigger if exists trg_reviews_updated_at on public.reviews;
create trigger trg_reviews_updated_at
  before update on public.reviews
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 6. RETURN REQUESTS
-- =============================================================================
create table if not exists public.return_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  order_id text,
  order_number text,
  order_code text,
  customer_name text not null,
  customer_phone text,
  product_name text,
  request_type text default 'return',
  reason text not null default '',
  photos jsonb default '[]'::jsonb,
  proof_images jsonb default '[]'::jsonb,
  status text not null default 'pending',
  seller_note text,
  refund_method text,
  refund_account text,
  refund_amount numeric(12,2),
  refund_trx_id text,
  trx_id text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_return_requests_store_id on public.return_requests(store_id);
create index if not exists idx_return_requests_store_created on public.return_requests(store_id, created_at desc);

drop trigger if exists trg_return_requests_updated_at on public.return_requests;
create trigger trg_return_requests_updated_at
  before update on public.return_requests
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 7. PROMO CODES
-- =============================================================================
create table if not exists public.promo_codes (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null,
  discount_type text not null default 'fixed',
  discount_value numeric(12,2) not null default 0,
  min_order numeric(12,2) not null default 0,
  min_order_amount numeric(12,2) not null default 0,
  max_discount numeric(12,2),
  usage_limit integer,
  usage_count integer not null default 0,
  used_count integer not null default 0,
  is_active boolean not null default true,
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (store_id, code)
);

create index if not exists idx_promo_codes_store_id on public.promo_codes(store_id);

-- =============================================================================
-- 8. BANNERS
-- =============================================================================
create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  kicker text,
  kicker_bn text,
  title text not null default '',
  title_bn text,
  subtitle text,
  subtitle_bn text,
  cta text,
  cta_bn text,
  image text,
  image_url text,
  gradient text,
  link_type text,
  link_value text,
  product_id uuid references public.products(id) on delete set null,
  section_key text,
  custom_url text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_banners_store_id on public.banners(store_id);

-- =============================================================================
-- 9. STORE CUSTOMERS
-- =============================================================================
create table if not exists public.store_customers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  full_name text,
  name text,
  phone text not null,
  email text,
  district text,
  address text,
  saved_addresses jsonb default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_store_customers_store_id on public.store_customers(store_id);
create index if not exists idx_store_customers_store_phone on public.store_customers(store_id, phone);

drop trigger if exists trg_store_customers_updated_at on public.store_customers;
create trigger trg_store_customers_updated_at
  before update on public.store_customers
  for each row execute function public.handle_updated_at();

-- =============================================================================
-- 10. STORE MESSAGES (Customer <-> Seller Live Chat)
-- =============================================================================
create table if not exists public.store_messages (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id text,
  customer_name text not null default 'Customer',
  customer_phone text,
  customer_email text,
  subject text,
  message text not null default '',
  body text,
  sender_role text not null default 'customer',
  sender_type text not null default 'customer',
  sender text default 'customer',
  is_from_seller boolean not null default false,
  seller_reply text,
  seller_reply_at timestamptz,
  is_read boolean not null default false,
  product_id text,
  product_title text,
  order_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_store_messages_store_id on public.store_messages(store_id);
create index if not exists idx_store_messages_store_created on public.store_messages(store_id, created_at desc);

-- =============================================================================
-- 11. STORE NOTIFICATIONS (Customer & Store-Wide Alerts)
-- =============================================================================
create table if not exists public.store_notifications (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_phone text,
  customer_name text,
  order_id text,
  product_id text,
  title text not null,
  message text not null default '',
  type text not null default 'order',
  source text default 'system',
  is_broadcast boolean not null default false,
  is_read boolean not null default false,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_store_notifications_store_id on public.store_notifications(store_id);
create index if not exists idx_store_notifications_store_created on public.store_notifications(store_id, created_at desc);

-- =============================================================================
-- 12. NOTIFICATIONS (Seller Admin Panel Alerts)
-- =============================================================================
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  title text not null,
  message text not null default '',
  type text not null default 'new_orders',
  is_read boolean not null default false,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_store_id on public.notifications(store_id);
create index if not exists idx_notifications_store_created on public.notifications(store_id, created_at desc);

-- =============================================================================
-- 13. PLATFORM SETTINGS
-- =============================================================================
create table if not exists public.platform_settings (
  id text primary key default 'main',
  seller_notice text not null default '',
  bkash_number text not null default '',
  nagad_number text not null default '',
  rocket_number text not null default '',
  payment_instructions text not null default '',
  platform_name text not null default 'Vexiso',
  platform_logo_url text,
  platform_brand_color text default '#0F766E',
  support_whatsapp text,
  support_phone text,
  support_messenger text,
  support_facebook text,
  support_email text,
  support_hours text,
  ai_logo_url text,
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- 14. SUBSCRIPTION PLANS
-- =============================================================================
create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null,
  badge text,
  price numeric(12,2) not null default 0,
  duration_days integer not null default 30,
  description text,
  features jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- 15. SUBSCRIPTION REQUESTS
-- =============================================================================
create table if not exists public.subscription_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  store_name text,
  owner_id uuid references auth.users(id) on delete set null,
  plan_id uuid references public.subscription_plans(id) on delete set null,
  plan_name text not null,
  amount numeric(12,2) not null default 0,
  payment_method text not null default 'bKash',
  sender_number text not null,
  sender_phone text,
  trx_id text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create index if not exists idx_subscription_requests_store_id on public.subscription_requests(store_id);

-- =============================================================================
-- 16. PLATFORM SUPPORT MESSAGES (Seller <-> Founder Support Chat)
-- =============================================================================
create table if not exists public.platform_support_messages (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  store_name text,
  sender_role text not null default 'seller',
  sender_name text,
  message text not null default '',
  attachment_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_platform_support_messages_store_id on public.platform_support_messages(store_id);

-- =============================================================================
-- GRANTS FOR DATA API
-- =============================================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;

-- =============================================================================
-- ENABLE ROW LEVEL SECURITY (ALL 16 TABLES)
-- =============================================================================
alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.landing_pages enable row level security;
alter table public.reviews enable row level security;
alter table public.return_requests enable row level security;
alter table public.promo_codes enable row level security;
alter table public.banners enable row level security;
alter table public.store_customers enable row level security;
alter table public.store_messages enable row level security;
alter table public.store_notifications enable row level security;
alter table public.notifications enable row level security;
alter table public.platform_settings enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscription_requests enable row level security;
alter table public.platform_support_messages enable row level security;

-- Helper expression notes:
-- Ownership check uses `coalesce(s.owner_id, s.user_id) = (select auth.uid())`

-- -----------------------------------------------------------------------------
-- stores policies
-- -----------------------------------------------------------------------------
drop policy if exists "stores_public_select" on public.stores;
create policy "stores_public_select" on public.stores
  for select to anon, authenticated
  using (true);

drop policy if exists "stores_owner_insert" on public.stores;
create policy "stores_owner_insert" on public.stores
  for insert to authenticated
  with check (coalesce(owner_id, user_id) = (select auth.uid()));

drop policy if exists "stores_owner_update" on public.stores;
create policy "stores_owner_update" on public.stores
  for update to authenticated
  using (coalesce(owner_id, user_id) = (select auth.uid()))
  with check (coalesce(owner_id, user_id) = (select auth.uid()));

drop policy if exists "stores_owner_delete" on public.stores;
create policy "stores_owner_delete" on public.stores
  for delete to authenticated
  using (coalesce(owner_id, user_id) = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- products policies
-- -----------------------------------------------------------------------------
drop policy if exists "products_public_select" on public.products;
create policy "products_public_select" on public.products
  for select to anon, authenticated
  using (true);

drop policy if exists "products_owner_insert" on public.products;
create policy "products_owner_insert" on public.products
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "products_owner_update" on public.products;
create policy "products_owner_update" on public.products
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "products_owner_delete" on public.products;
create policy "products_owner_delete" on public.products
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- banners policies
-- -----------------------------------------------------------------------------
drop policy if exists "banners_public_select" on public.banners;
create policy "banners_public_select" on public.banners
  for select to anon, authenticated
  using (true);

drop policy if exists "banners_owner_write" on public.banners;
create policy "banners_owner_write" on public.banners
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "banners_owner_update" on public.banners;
create policy "banners_owner_update" on public.banners
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "banners_owner_delete" on public.banners;
create policy "banners_owner_delete" on public.banners
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- landing_pages policies
-- -----------------------------------------------------------------------------
drop policy if exists "landing_pages_public_select" on public.landing_pages;
create policy "landing_pages_public_select" on public.landing_pages
  for select to anon, authenticated
  using (true);

drop policy if exists "landing_pages_owner_insert" on public.landing_pages;
create policy "landing_pages_owner_insert" on public.landing_pages
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "landing_pages_owner_update" on public.landing_pages;
create policy "landing_pages_owner_update" on public.landing_pages
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "landing_pages_owner_delete" on public.landing_pages;
create policy "landing_pages_owner_delete" on public.landing_pages
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- promo_codes policies
-- -----------------------------------------------------------------------------
drop policy if exists "promo_codes_public_select" on public.promo_codes;
create policy "promo_codes_public_select" on public.promo_codes
  for select to anon, authenticated
  using (true);

drop policy if exists "promo_codes_owner_insert" on public.promo_codes;
create policy "promo_codes_owner_insert" on public.promo_codes
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "promo_codes_owner_update" on public.promo_codes;
create policy "promo_codes_owner_update" on public.promo_codes
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "promo_codes_owner_delete" on public.promo_codes;
create policy "promo_codes_owner_delete" on public.promo_codes
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- orders policies (storefront checkout/tracking + seller management)
-- -----------------------------------------------------------------------------
drop policy if exists "orders_select_storefront_and_seller" on public.orders;
create policy "orders_select_storefront_and_seller" on public.orders
  for select to anon, authenticated
  using (true);

drop policy if exists "orders_insert_storefront_and_seller" on public.orders;
create policy "orders_insert_storefront_and_seller" on public.orders
  for insert to anon, authenticated
  with check (store_id is not null);

drop policy if exists "orders_update_storefront_and_seller" on public.orders;
create policy "orders_update_storefront_and_seller" on public.orders
  for update to anon, authenticated
  using (store_id is not null)
  with check (store_id is not null);

drop policy if exists "orders_owner_delete" on public.orders;
create policy "orders_owner_delete" on public.orders
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- reviews policies
-- -----------------------------------------------------------------------------
drop policy if exists "reviews_public_select" on public.reviews;
create policy "reviews_public_select" on public.reviews
  for select to anon, authenticated
  using (true);

drop policy if exists "reviews_public_insert" on public.reviews;
create policy "reviews_public_insert" on public.reviews
  for insert to anon, authenticated
  with check (store_id is not null and rating between 1 and 5);

drop policy if exists "reviews_public_update" on public.reviews;
create policy "reviews_public_update" on public.reviews
  for update to anon, authenticated
  using (store_id is not null)
  with check (store_id is not null);

drop policy if exists "reviews_owner_delete" on public.reviews;
create policy "reviews_owner_delete" on public.reviews
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- return_requests policies
-- -----------------------------------------------------------------------------
drop policy if exists "return_requests_select" on public.return_requests;
create policy "return_requests_select" on public.return_requests
  for select to anon, authenticated
  using (true);

drop policy if exists "return_requests_insert" on public.return_requests;
create policy "return_requests_insert" on public.return_requests
  for insert to anon, authenticated
  with check (store_id is not null);

drop policy if exists "return_requests_update" on public.return_requests;
create policy "return_requests_update" on public.return_requests
  for update to anon, authenticated
  using (store_id is not null)
  with check (store_id is not null);

drop policy if exists "return_requests_delete" on public.return_requests;
create policy "return_requests_delete" on public.return_requests
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- store_customers policies
-- -----------------------------------------------------------------------------
drop policy if exists "store_customers_select" on public.store_customers;
create policy "store_customers_select" on public.store_customers
  for select to anon, authenticated
  using (true);

drop policy if exists "store_customers_insert" on public.store_customers;
create policy "store_customers_insert" on public.store_customers
  for insert to anon, authenticated
  with check (store_id is not null);

drop policy if exists "store_customers_update" on public.store_customers;
create policy "store_customers_update" on public.store_customers
  for update to anon, authenticated
  using (store_id is not null)
  with check (store_id is not null);

drop policy if exists "store_customers_owner_delete" on public.store_customers;
create policy "store_customers_owner_delete" on public.store_customers
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- store_messages policies
-- -----------------------------------------------------------------------------
drop policy if exists "store_messages_select" on public.store_messages;
create policy "store_messages_select" on public.store_messages
  for select to anon, authenticated
  using (true);

drop policy if exists "store_messages_insert" on public.store_messages;
create policy "store_messages_insert" on public.store_messages
  for insert to anon, authenticated
  with check (store_id is not null);

drop policy if exists "store_messages_update" on public.store_messages;
create policy "store_messages_update" on public.store_messages
  for update to anon, authenticated
  using (store_id is not null)
  with check (store_id is not null);

drop policy if exists "store_messages_owner_delete" on public.store_messages;
create policy "store_messages_owner_delete" on public.store_messages
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- store_notifications policies
-- -----------------------------------------------------------------------------
drop policy if exists "store_notifications_select" on public.store_notifications;
create policy "store_notifications_select" on public.store_notifications
  for select to anon, authenticated
  using (true);

drop policy if exists "store_notifications_insert" on public.store_notifications;
create policy "store_notifications_insert" on public.store_notifications
  for insert to anon, authenticated
  with check (store_id is not null);

drop policy if exists "store_notifications_update" on public.store_notifications;
create policy "store_notifications_update" on public.store_notifications
  for update to anon, authenticated
  using (store_id is not null)
  with check (store_id is not null);

drop policy if exists "store_notifications_owner_delete" on public.store_notifications;
create policy "store_notifications_owner_delete" on public.store_notifications
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- notifications (seller-only alerts)
-- -----------------------------------------------------------------------------
drop policy if exists "notifications_owner_select" on public.notifications;
create policy "notifications_owner_select" on public.notifications
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "notifications_owner_insert" on public.notifications;
create policy "notifications_owner_insert" on public.notifications
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "notifications_owner_update" on public.notifications;
create policy "notifications_owner_update" on public.notifications
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "notifications_owner_delete" on public.notifications;
create policy "notifications_owner_delete" on public.notifications
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- platform_settings & subscription_plans (public read)
-- -----------------------------------------------------------------------------
drop policy if exists "platform_settings_public_select" on public.platform_settings;
create policy "platform_settings_public_select" on public.platform_settings
  for select to anon, authenticated
  using (true);

drop policy if exists "subscription_plans_public_select" on public.subscription_plans;
create policy "subscription_plans_public_select" on public.subscription_plans
  for select to anon, authenticated
  using (true);

-- -----------------------------------------------------------------------------
-- subscription_requests (seller-scoped)
-- -----------------------------------------------------------------------------
drop policy if exists "subscription_requests_owner_select" on public.subscription_requests;
create policy "subscription_requests_owner_select" on public.subscription_requests
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "subscription_requests_owner_insert" on public.subscription_requests;
create policy "subscription_requests_owner_insert" on public.subscription_requests
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- -----------------------------------------------------------------------------
-- platform_support_messages (seller-scoped)
-- -----------------------------------------------------------------------------
drop policy if exists "platform_support_messages_owner_select" on public.platform_support_messages;
create policy "platform_support_messages_owner_select" on public.platform_support_messages
  for select to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "platform_support_messages_owner_insert" on public.platform_support_messages;
create policy "platform_support_messages_owner_insert" on public.platform_support_messages
  for insert to authenticated
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "platform_support_messages_owner_update" on public.platform_support_messages;
create policy "platform_support_messages_owner_update" on public.platform_support_messages
  for update to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

drop policy if exists "platform_support_messages_owner_delete" on public.platform_support_messages;
create policy "platform_support_messages_owner_delete" on public.platform_support_messages
  for delete to authenticated
  using (exists (
    select 1 from public.stores s
    where s.id = store_id and coalesce(s.owner_id, s.user_id) = (select auth.uid())
  ));

-- =============================================================================
-- STORAGE BUCKETS (store-assets, product-images, review-media)
-- =============================================================================
insert into storage.buckets (id, name, public)
values
  ('store-assets', 'store-assets', true),
  ('product-images', 'product-images', true),
  ('review-media', 'review-media', true)
on conflict (id) do update set public = true;

-- Public read access for all 3 buckets
drop policy if exists "public_read_mastar_buckets" on storage.objects;
create policy "public_read_mastar_buckets" on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('store-assets', 'product-images', 'review-media'));

-- Seller upload/update/delete for store-assets & product-images (upsert needs INSERT+SELECT+UPDATE)
drop policy if exists "seller_upload_store_product_assets" on storage.objects;
create policy "seller_upload_store_product_assets" on storage.objects
  for insert to authenticated
  with check (bucket_id in ('store-assets', 'product-images'));

drop policy if exists "seller_update_store_product_assets" on storage.objects;
create policy "seller_update_store_product_assets" on storage.objects
  for update to authenticated
  using (bucket_id in ('store-assets', 'product-images'))
  with check (bucket_id in ('store-assets', 'product-images'));

drop policy if exists "seller_delete_store_product_assets" on storage.objects;
create policy "seller_delete_store_product_assets" on storage.objects
  for delete to authenticated
  using (bucket_id in ('store-assets', 'product-images'));

-- Customer/Seller upload/update/delete for review-media
drop policy if exists "public_upload_review_media" on storage.objects;
create policy "public_upload_review_media" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'review-media');

drop policy if exists "public_update_review_media" on storage.objects;
create policy "public_update_review_media" on storage.objects
  for update to anon, authenticated
  using (bucket_id = 'review-media')
  with check (bucket_id = 'review-media');

drop policy if exists "seller_delete_review_media" on storage.objects;
create policy "seller_delete_review_media" on storage.objects
  for delete to authenticated
  using (bucket_id = 'review-media');

-- =============================================================================
-- SUPABASE REALTIME PUBLICATION
-- =============================================================================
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
    'reviews'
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

-- =============================================================================
-- SEED DEFAULT PLATFORM SETTINGS & SUBSCRIPTION PLANS
-- =============================================================================
insert into public.platform_settings (
  id,
  platform_name,
  platform_brand_color,
  seller_notice,
  payment_instructions
)
values (
  'main',
  'Vexiso',
  '#0F766E',
  'Welcome to Vexiso Seller Admin Panel!',
  'Send payment via bKash/Nagad/Rocket and submit your Transaction ID.'
)
on conflict (id) do nothing;

insert into public.subscription_plans (code, name, badge, price, duration_days, description, features, is_active)
values
  (
    'starter',
    'Starter',
    'Popular',
    499,
    30,
    'Everything you need to launch your online store.',
    '["Up to 100 products","Custom storefront theme","COD & bKash/Nagad support","Order tracking & notifications"]'::jsonb,
    true
  ),
  (
    'business',
    'Business',
    'Best Value',
    999,
    30,
    'For growing sellers running ads and high-volume orders.',
    '["Unlimited products","Landing pages & pixel tracking","Promo codes & flash sales","Return/refund management"]'::jsonb,
    true
  ),
  (
    'pro',
    'Pro',
    null,
    1999,
    30,
    'Full white-label SaaS toolkit with priority support.',
    '["Everything in Business","Custom domain support","Courier API integrations","Priority founder support"]'::jsonb,
    true
  )
on conflict (code) do nothing;
