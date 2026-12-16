-- Stoph Shop — 16: security hardening (additive & idempotent). Run AFTER 15. Earlier migrations are NOT modified.
-- One transaction: on any error nothing is applied. NOT executed in the build environment (no PostgreSQL there):
-- run it on a staging project / after a backup first, then run tests/db/db_tests_hardening.sql.
-- It deletes no data, no table, no role and no permission, and does not touch pricing, orders, MFA or staff rules.
begin;

-- 1) Internal helpers must not be callable by signed-in users through the API (/rpc/...).
--    They are only used inside SECURITY DEFINER functions, which run as the function owner and keep working.
--    (Migration 07 revoked them from public/anon only; Supabase also grants EXECUTE to "authenticated" by default.)
revoke all on function public._caller_can_grant(uuid[]) from public, anon, authenticated;
revoke all on function public._assert_owner_remains() from public, anon, authenticated;

-- 2) Storage "product-images": the UPDATE policy (migration 07) had no WITH CHECK, so a staff member could MOVE/RENAME an
--    object to any name (other folder, other extension). Apply the same rules migration 10 gave INSERT:
--    "<existing product id>/<file>.(jpg|jpeg|png|webp)". Same permission as before (products.update).
drop policy if exists product_images_update on storage.objects;
create policy product_images_update on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.has_permission('products.update'))
  with check (
    bucket_id = 'product-images'
    and public.has_permission('products.update')
    and lower(storage.extension(name)) in ('jpg', 'jpeg', 'png', 'webp')
    and exists (select 1 from public.products p where p.id::text = (storage.foldername(name))[1]));

-- 3) Banner links: "/\host" is read by browsers as "//host" (open redirect). The old CHECK allowed a backslash.
--    NOT VALID = existing rows are left untouched (nothing is deleted or rewritten); every new/changed row is checked.
alter table public.banners drop constraint if exists banners_link_url_safe_chars;
alter table public.banners add constraint banners_link_url_safe_chars
  check (link_url is null or (strpos(link_url, chr(92)) = 0 and link_url !~ '[[:cntrl:]]')) not valid;

commit;

-- Optional, read-only: rows that existed before this migration and still contain a backslash (fix them in Admin > Banners):
--   select id, title_fr, link_url from public.banners where link_url is not null and strpos(link_url, chr(92)) > 0;
