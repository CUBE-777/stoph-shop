-- Stoph Shop — Phase 4 / 14: free delivery (admin-controlled), enforced where orders are priced.
-- Run AFTER 13. One transaction: on any error nothing is applied. NOT executed against a real Supabase project.
-- Safe by default: the feature ships DISABLED ('off'), so shipping behaves exactly as before until the admin enables it.
--
-- Why a migration is unavoidable: the delivery fee is decided inside public._price_order (used by quote_order AND by
-- create_order). Checking the free-delivery rule only in the browser would let anyone tamper with it, so the rule must live here.
--
-- Nothing else changes: no new table, no RLS change, no change to permissions/roles/MFA. Settings reuse the existing
-- public.app_settings table (already audited by trigger and unreadable by anon/authenticated). Existing orders keep
-- the shipping_fee they were saved with: this migration never touches public.orders.
begin;

-- 1) Settings (defaults only; an existing value is never overwritten)
insert into public.app_settings (key, value) values ('free_shipping_mode', 'off'), ('free_shipping_min', '0')
  on conflict (key) do nothing;

-- 2) Public read of the CONFIGURATION only (mode + threshold). app_settings itself stays closed to the browser.
create or replace function public.get_free_shipping() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'mode', case when m.value in ('all', 'min') then m.value else 'off' end,
    'min',  case when n.value ~ '^[0-9]+(\.[0-9]{1,2})?$' then n.value::numeric else 0 end)
  from (select coalesce((select value from public.app_settings where key = 'free_shipping_mode'), 'off') as value) m,
       (select coalesce((select value from public.app_settings where key = 'free_shipping_min'), '0') as value) n;
$$;
revoke all on function public.get_free_shipping() from public;
grant execute on function public.get_free_shipping() to anon, authenticated;

-- 3) Admin write: same permission as the rest of the Shipping screen (has_permission also enforces MFA when enabled).
create or replace function public.set_free_shipping(p_mode text, p_min numeric default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_min numeric(10,2);
begin
  if not public.has_permission('shipping.manage') then raise exception 'forbidden'; end if;
  if p_mode is null or p_mode not in ('off', 'all', 'min') then raise exception 'invalid_free_shipping'; end if;
  if p_mode = 'min' then
    if p_min is null or p_min <= 0 or p_min > 1000000 or p_min <> round(p_min, 2) then raise exception 'invalid_free_shipping'; end if;
    v_min := p_min;
  else
    -- keep the last threshold when switching off/all, so re-enabling 'min' does not lose it
    select coalesce((select value::numeric(10,2) from public.app_settings where key = 'free_shipping_min' and value ~ '^[0-9]+(\.[0-9]{1,2})?$'), 0) into v_min;
  end if;
  insert into public.app_settings (key, value, updated_at) values ('free_shipping_mode', p_mode, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.app_settings (key, value, updated_at) values ('free_shipping_min', v_min::text, now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  return public.get_free_shipping();
end $$;
revoke all on function public.set_free_shipping(text, numeric) from public, anon;
grant execute on function public.set_free_shipping(text, numeric) to authenticated;

-- 4) _price_order = migration 11's version + the free-delivery rule in the shipping section (marked below).
--    Adds two output keys: shipping_base (what the city rate would have been) and free_shipping (boolean).
--    quote_order and create_order are NOT redefined: create_order already stores (v_price->>'shipping_fee') and 'total'.
create or replace function public._price_order(p_items jsonb, p_city text, p_coupon text, p_phone text, p_lock boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_item jsonb; v_prod public.products%rowtype; v_var public.product_variants%rowtype;
  v_qty int; v_orig numeric(10,2); v_unit numeric(10,2); v_sale_on boolean;
  v_subtotal numeric(10,2) := 0; v_pdisc numeric(10,2) := 0; v_cdisc numeric(10,2) := 0; v_fee numeric(10,2);
  v_base_fee numeric(10,2); v_free boolean := false; v_fs_mode text; v_fs_min numeric;
  v_lines jsonb := '[]'::jsonb;
  v_cp public.coupons%rowtype;
  v_code text := nullif(upper(btrim(coalesce(p_coupon, ''))), '');
  v_city text := btrim(coalesce(p_city, ''));
  v_uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'invalid_items';
  end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id', '') !~ v_uuid_re
       or coalesce(v_item->>'quantity', '') !~ '^[0-9]{1,2}$'
       or (v_item ? 'variant_id' and jsonb_typeof(v_item->'variant_id') <> 'null'
           and coalesce(v_item->>'variant_id', '') !~ v_uuid_re) then
      raise exception 'invalid_items';
    end if;
    v_qty := (v_item->>'quantity')::int;
    if v_qty < 1 or v_qty > 20 then raise exception 'invalid_quantity'; end if;

    select * into v_prod from public.products where id = (v_item->>'product_id')::uuid and is_published for share;
    if not found then raise exception 'product_unavailable'; end if;

    v_var := null;
    if exists (select 1 from public.product_variants where product_id = v_prod.id) then
      if coalesce(v_item->>'variant_id', '') = '' then raise exception 'variant_required'; end if;
      select * into v_var from public.product_variants
        where id = (v_item->>'variant_id')::uuid and product_id = v_prod.id for share;
      if not found then raise exception 'invalid_variant'; end if;
      if not v_var.is_available then raise exception 'variant_unavailable'; end if;
    else
      if coalesce(v_item->>'variant_id', '') <> '' then raise exception 'invalid_variant'; end if;
      if not v_prod.is_available then raise exception 'product_unavailable'; end if;
    end if;

    v_orig := v_prod.price;
    v_sale_on := v_prod.sale_price is not null
      and (v_prod.sale_starts_at is null or v_prod.sale_starts_at <= now())
      and (v_prod.sale_ends_at is null or v_prod.sale_ends_at > now());
    v_unit := case when v_sale_on then v_prod.sale_price else v_prod.price end;
    v_subtotal := v_subtotal + v_unit * v_qty;
    v_pdisc := v_pdisc + (v_orig - v_unit) * v_qty;

    v_lines := v_lines || jsonb_build_object(
      'product_id', v_prod.id, 'variant_id', v_var.id,
      'name_ar', v_prod.name_ar, 'name_fr', v_prod.name_fr,
      'label_ar', v_var.label_ar, 'label_fr', v_var.label_fr,
      'unit_price', v_orig, 'discount', v_orig - v_unit, 'final', v_unit,
      'qty', v_qty, 'line_total', v_unit * v_qty);
  end loop;

  -- ---- coupon (all conditions checked here, never trusted from the browser) ----
  if v_code is not null then
    if p_lock then select * into v_cp from public.coupons where code = v_code for update;
    else select * into v_cp from public.coupons where code = v_code; end if;
    if not found or not v_cp.is_active
       or (v_cp.starts_at is not null and v_cp.starts_at > now())
       or (v_cp.ends_at is not null and v_cp.ends_at <= now())
       or (v_cp.max_uses is not null and v_cp.used_count >= v_cp.max_uses)
       or (v_cp.one_per_phone and p_phone is not null
           and exists (select 1 from public.coupon_redemptions r where r.coupon_id = v_cp.id and r.phone = p_phone)) then
      raise exception 'coupon_invalid';
    end if;
    if v_subtotal < v_cp.min_order then raise exception 'coupon_min_order'; end if;
    v_cdisc := case v_cp.discount_type when 'percent' then round(v_subtotal * v_cp.value / 100, 2) else v_cp.value end;
    if v_cp.max_discount is not null then v_cdisc := least(v_cdisc, v_cp.max_discount); end if;
    v_cdisc := least(v_cdisc, v_subtotal);        -- a coupon can never push the products below zero
  end if;

  -- ---- shipping: city rate, else default; then the free-delivery rule (admin setting, decided HERE only) ----
  select fee into v_base_fee from public.shipping_rates
    where is_active and not is_default and public.city_key(city) = public.city_key(v_city)
    order by created_at limit 1;
  if v_base_fee is null then select fee into v_base_fee from public.shipping_rates where is_active and is_default limit 1; end if;

  select value into v_fs_mode from public.app_settings where key = 'free_shipping_mode';
  begin
    select value::numeric into v_fs_min from public.app_settings where key = 'free_shipping_min';
  exception when others then v_fs_min := null;       -- a corrupt value can never make shipping free
  end;
  -- 'min' compares the amount the customer pays for the goods: products after sale prices AND after the coupon.
  v_free := case coalesce(v_fs_mode, 'off')
    when 'all' then true
    when 'min' then v_fs_min is not null and v_fs_min > 0 and (v_subtotal - v_cdisc) >= v_fs_min
    else false end;

  if v_free then v_fee := 0;
  else
    v_fee := v_base_fee;
    if v_fee is null then raise exception 'shipping_unavailable'; end if;
  end if;

  return jsonb_build_object('lines', v_lines, 'subtotal', v_subtotal, 'product_discount', v_pdisc,
    'coupon_id', v_cp.id, 'coupon_code', v_cp.code, 'coupon_discount', v_cdisc,
    'shipping_fee', v_fee, 'shipping_base', v_base_fee, 'free_shipping', v_free,
    'total', v_subtotal - v_cdisc + v_fee);
end $$;
revoke all on function public._price_order(jsonb, text, text, text, boolean) from public, anon, authenticated;

commit;
