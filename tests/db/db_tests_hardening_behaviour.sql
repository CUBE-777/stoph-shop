-- Stoph Shop — behaviour tests for migration 16. Run AFTER 16, in the SQL Editor. Runs in a transaction that is ROLLED BACK.
begin;
insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000001', 'h16-owner@test.local'), ('cccccccc-0000-0000-0000-000000000002', 'h16-visitor@test.local');
insert into public.staff_profiles (user_id, full_name) values ('cccccccc-0000-0000-0000-000000000001', 'o');
insert into public.staff_role_assignments (user_id, role_id) select 'cccccccc-0000-0000-0000-000000000001', id from public.roles where key = 'owner';
insert into public.products (id, slug, name_ar, name_fr, price) values ('cccccccc-0000-0000-0000-0000000000a1', 'h16-p', 'ت', 'T', 10);
insert into storage.buckets (id, name, public) values ('product-images', 'product-images', true) on conflict (id) do nothing;
insert into storage.objects (bucket_id, name) values ('product-images', 'cccccccc-0000-0000-0000-0000000000a1/a.webp');

-- banner links: backslash / control characters refused, normal links accepted
do $$ declare ok boolean; begin
  ok := false; begin insert into public.banners (title_ar, title_fr, link_type, link_url) values ('a', 'a', 'url', '/' || chr(92) || 'evil.com'); exception when check_violation then ok := true; end;
  if not ok then raise exception 'FAIL backslash link accepted'; end if;
  insert into public.banners (title_ar, title_fr, link_type, link_url) values ('a', 'a', 'url', '/products?category=x');
  insert into public.banners (title_ar, title_fr, link_type, link_url) values ('a', 'a', 'url', 'https://example.com/x');
end $$;

-- staff (owner) may rename inside the product folder, but not out of it nor to a non-image extension
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
do $$ declare ok boolean; n int; begin
  update storage.objects set name = 'cccccccc-0000-0000-0000-0000000000a1/b.webp' where bucket_id = 'product-images';
  get diagnostics n = row_count; if n <> 1 then raise exception 'FAIL legit rename blocked (%)', n; end if;
  ok := false; begin update storage.objects set name = 'cccccccc-0000-0000-0000-0000000000a1/x.html' where bucket_id = 'product-images'; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL rename to .html allowed'; end if;
  ok := false; begin update storage.objects set name = 'elsewhere/x.webp' where bucket_id = 'product-images'; exception when others then ok := true; end;
  if not ok then raise exception 'FAIL rename outside product folder allowed'; end if;
  ok := false; begin perform public._caller_can_grant('{}'); exception when insufficient_privilege then ok := true; end;
  if not ok then raise exception 'FAIL helper callable by signed-in user'; end if;
end $$;

-- a signed-in non-staff user (customer-like) gets nothing
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000002","role":"authenticated"}', true);
do $$ declare n int; ok boolean; begin
  select count(*) into n from public.orders; if n <> 0 then raise exception 'FAIL non-staff reads orders'; end if;
  select count(*) into n from public.customers; if n <> 0 then raise exception 'FAIL non-staff reads customers'; end if;
  select count(*) into n from public.staff_profiles; if n <> 0 then raise exception 'FAIL non-staff reads staff'; end if;
  ok := false; begin perform public.admin_customers(); exception when others then ok := (sqlerrm = 'forbidden'); end;
  if not ok then raise exception 'FAIL non-staff admin_customers'; end if;
  ok := false; begin update storage.objects set name = 'cccccccc-0000-0000-0000-0000000000a1/z.webp'; get diagnostics n = row_count; ok := (n = 0); exception when others then ok := true; end;
  if not ok then raise exception 'FAIL non-staff updated storage'; end if;
end $$;
reset role;
do $$ begin raise notice 'ALL HARDENING BEHAVIOUR TESTS PASSED (transaction will be rolled back)'; end $$;
rollback;
