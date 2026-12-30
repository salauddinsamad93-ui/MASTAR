-- =============================================================================
-- MASTAR Branding Rename Migration
-- Updates platform defaults and existing default seed values from Vexiso to
-- MASTAR / MASTAR WEB SELLER while leaving custom seller branding untouched.
-- =============================================================================

alter table public.platform_settings
  alter column platform_name set default 'MASTAR';

update public.platform_settings
set
  platform_name = 'MASTAR',
  seller_notice = case
    when seller_notice = 'Welcome to Vexiso Seller Admin Panel!' then 'Welcome to MASTAR WEB SELLER!'
    else seller_notice
  end,
  updated_at = now()
where id = 'main'
  and (
    platform_name = 'Vexiso'
    or seller_notice = 'Welcome to Vexiso Seller Admin Panel!'
  );
