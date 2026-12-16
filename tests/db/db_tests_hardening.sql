-- Stoph Shop — checks for migration 16. READ-ONLY (no data is changed). Run in the Supabase SQL Editor AFTER 16.
-- Every check raises an exception on failure; "all hardening checks passed" at the end means they all held.
do $$
declare v_def text;
begin
  -- helpers closed to signed-in users and visitors
  assert not has_function_privilege('authenticated', 'public._caller_can_grant(uuid[])', 'execute'), '_caller_can_grant still executable by authenticated';
  assert not has_function_privilege('anon',          'public._caller_can_grant(uuid[])', 'execute'), '_caller_can_grant executable by anon';
  assert not has_function_privilege('authenticated', 'public._assert_owner_remains()',   'execute'), '_assert_owner_remains still executable by authenticated';

  -- visitors can only run the storefront RPCs
  assert has_function_privilege('anon', 'public.create_order(jsonb,jsonb,text)', 'execute'), 'create_order must stay public';
  assert has_function_privilege('anon', 'public.quote_order(jsonb,text,text,text)', 'execute'), 'quote_order must stay public';
  assert has_function_privilege('anon', 'public.track_order(text,text)', 'execute'), 'track_order must stay public';
  assert not has_function_privilege('anon', 'public.has_permission(text)', 'execute'), 'has_permission executable by anon';
  assert not has_function_privilege('anon', 'public.set_order_status(uuid,text,text)', 'execute'), 'set_order_status executable by anon';
  assert not has_function_privilege('anon', 'public.admin_customers(text,int)', 'execute'), 'admin_customers executable by anon';
  assert not has_function_privilege('authenticated', 'public._price_order(jsonb,text,text,text,boolean)', 'execute'), '_price_order executable by authenticated';
  assert not has_function_privilege('authenticated', 'public._mfa_satisfied()', 'execute'), '_mfa_satisfied executable by authenticated';

  -- storage UPDATE policy now has a WITH CHECK
  assert exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
                 and policyname = 'product_images_update' and with_check is not null and with_check ilike '%storage.foldername%'),
         'product_images_update has no WITH CHECK';

  -- banner link constraint exists
  assert exists (select 1 from pg_constraint where conname = 'banners_link_url_safe_chars' and conrelid = 'public.banners'::regclass),
         'banners_link_url_safe_chars missing';

  -- sensitive tables stay closed to visitors
  assert not has_table_privilege('anon', 'public.orders', 'select'), 'anon can read orders';
  assert not has_table_privilege('anon', 'public.customers', 'select'), 'anon can read customers';
  assert not has_table_privilege('anon', 'public.app_settings', 'select'), 'anon can read app_settings';
  assert not has_table_privilege('authenticated', 'public.rate_events', 'select'), 'authenticated can read rate_events';
  assert not has_table_privilege('authenticated', 'public.audit_logs', 'insert'), 'authenticated can write audit_logs';

  -- every public table has RLS on
  assert not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
                     where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 'a public table has RLS disabled';

  -- every SECURITY DEFINER function pins its search_path
  select string_agg(p.proname, ', ') into v_def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  assert v_def is null, 'SECURITY DEFINER without search_path: ' || coalesce(v_def, '');
  raise notice 'all hardening checks passed';
end $$;
