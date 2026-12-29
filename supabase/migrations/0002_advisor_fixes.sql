-- =============================================================================
-- MASTAR Supabase Advisor Fixes
-- =============================================================================
-- 1. Revoke public/anon/authenticated EXECUTE on public.rls_auto_enable()
--    (created by Supabase's "Enable RLS on new tables automatically" setting).
-- 2. Add covering indexes for the 3 foreign keys flagged by Supabase linter.
-- =============================================================================

do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'rls_auto_enable'
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

create index if not exists idx_banners_product_id
  on public.banners(product_id);

create index if not exists idx_subscription_requests_owner_id
  on public.subscription_requests(owner_id);

create index if not exists idx_subscription_requests_plan_id
  on public.subscription_requests(plan_id);
