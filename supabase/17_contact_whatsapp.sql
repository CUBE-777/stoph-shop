-- Stoph Shop — 17: store WhatsApp number editable from /admin (Settings), read by the storefront.
-- Run AFTER 16. One transaction: on any error nothing is applied. Same pattern as migration 14 (free delivery).
-- Additive only: no new table, no RLS change, no change to permissions/roles/MFA. The number lives in the existing
-- public.app_settings table (audited by trigger, closed to anon/authenticated); the browser only talks to two functions.
-- Until this is applied (or while the value is empty) the storefront keeps using VITE_CONTACT_WHATSAPP, so nothing breaks.
begin;

-- 1) Default (an existing value is never overwritten)
insert into public.app_settings (key, value) values ('contact_whatsapp', '')
  on conflict (key) do nothing;

-- 2) Public read: digits only, international format without "+" (e.g. 212612345678), or '' when not set / not valid.
create or replace function public.get_contact_whatsapp() returns text
language sql stable security definer set search_path = public as $$
  select case when s.value ~ '^[0-9]{8,15}$' then s.value else '' end
  from (select coalesce((select value from public.app_settings where key = 'contact_whatsapp'), '') as value) s;
$$;
revoke all on function public.get_contact_whatsapp() from public;
grant execute on function public.get_contact_whatsapp() to anon, authenticated;

-- 3) Admin write: needs settings.manage (has_permission also enforces MFA when enabled). Empty string clears the value.
create or replace function public.set_contact_whatsapp(p_number text) returns text
language plpgsql security definer set search_path = public as $$
declare v text := regexp_replace(coalesce(p_number, ''), '[^0-9]', '', 'g');
begin
  if not public.has_permission('settings.manage') then raise exception 'forbidden'; end if;
  if v <> '' and v !~ '^[1-9][0-9]{7,14}$' then raise exception 'invalid_whatsapp'; end if;
  insert into public.app_settings (key, value, updated_at) values ('contact_whatsapp', v, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  return public.get_contact_whatsapp();
end $$;
revoke all on function public.set_contact_whatsapp(text) from public, anon;
grant execute on function public.set_contact_whatsapp(text) to authenticated;

commit;
