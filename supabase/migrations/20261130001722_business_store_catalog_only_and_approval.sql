begin;

-- A catalog-only school publishes example prices without collecting customer details.
alter table public.company_store_settings
  add column catalog_only boolean not null default false,
  drop constraint company_store_settings_whatsapp_check,
  add constraint company_store_contact_mode check (
    (catalog_only and whatsapp = '') or
    (not catalog_only and whatsapp ~ '^[0-9]{10,13}$')
  );

create or replace function public.set_store_settings(p_company uuid, p_name text, p_slogan text, p_whatsapp text, p_accent text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  if not public.company_any_permission(p_company, 'shop.manage') then raise exception 'Not allowed' using errcode = '42501'; end if;
  insert into public.company_store_settings (company_id, name, slogan, whatsapp, accent, updated_by)
    values (p_company, trim(p_name), coalesce(trim(p_slogan), ''), regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g'), p_accent, auth.uid())
    on conflict (company_id) do update set name = excluded.name, slogan = excluded.slogan, whatsapp = excluded.whatsapp, catalog_only = false, accent = excluded.accent, updated_by = excluded.updated_by, updated_at = now();
  perform public.company_audit(p_company, null, 'shop.settings', trim(p_name));
end;
$$;

create function public.set_store_catalog_only(p_company uuid, p_name text, p_slogan text, p_accent text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '28000'; end if;
  if not public.company_any_permission(p_company, 'shop.manage') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.company_store_settings (company_id, name, slogan, whatsapp, accent, catalog_only, updated_by)
  values (p_company, trim(p_name), coalesce(trim(p_slogan), ''), '', p_accent, true, auth.uid())
  on conflict (company_id) do update set
    name = excluded.name, slogan = excluded.slogan, whatsapp = '', accent = excluded.accent,
    catalog_only = true, updated_by = excluded.updated_by, updated_at = now();
  perform public.company_audit(p_company, null, 'shop.catalog_only', trim(p_name));
end;
$$;

create or replace function public.create_public_order(p_slug text, p_customer text, p_phone text, p_items jsonb, p_affiliate_code text default null, p_coupon_code text default null)
returns table (order_number text, token text, total_cents integer)
language plpgsql security definer set search_path = '' as $$
declare cid uuid := public.company_published_id(p_slug); lim record; phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'); uid uuid := auth.uid(); r public.app_role;
  v_token text; oid uuid; o public.company_orders;
begin
  if cid is null then raise exception 'Store not available' using errcode = 'P0002'; end if;
  -- The shared row lock serializes this decision with changes to the store settings.
  perform 1 from public.company_store_settings s
    where s.company_id = cid and s.published and s.public_slug = lower(p_slug)
      and not s.catalog_only for share;
  if not found then raise exception 'Store is catalog only' using errcode = '55000'; end if;
  select * into lim from public.company_public_limits();
  if phone !~ '^[0-9]{10,13}$' then raise exception 'Invalid phone' using errcode = '22023'; end if;
  if char_length(trim(coalesce(p_customer, ''))) not between 3 and 80 then raise exception 'Invalid name' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > lim.max_items then raise exception 'From 1 to % items', lim.max_items using errcode = '22023'; end if;
  if uid is not null then
    select role into r from public.profiles where id = uid;
    if r = 'admin' then raise exception 'Not allowed for this account' using errcode = '42501'; end if;
  end if;
  if trim(coalesce(p_coupon_code, '')) <> '' and public.auth_email() is null then raise exception 'Sign in with a confirmed e-mail to use a coupon' using errcode = '28000'; end if;
  -- Serializa por telefone: dez pedidos simultâneos do mesmo número contam um a um.
  perform pg_advisory_xact_lock(hashtextextended(cid::text || ':' || phone, 0));
  if (select count(*) from public.company_orders where company_id = cid and created_by is null and customer_phone = phone and created_at > now() - interval '1 hour') >= lim.per_phone_hour
     or (select count(*) from public.company_orders where company_id = cid and created_by is null and customer_phone = phone and created_at > now() - interval '1 day') >= lim.per_phone_day
     or (select count(*) from public.company_orders where company_id = cid and created_by is null and created_at > now() - interval '1 hour') >= lim.per_company_hour
     or (select count(*) from public.company_orders where company_id = cid and created_by is null and status = 'received') >= lim.open_cap then
    raise exception 'Too many requests. Try again later.' using errcode = '54000';
  end if;
  v_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  oid := public.company_place_order(cid, p_customer, phone, 'vitrine', p_items, nullif(trim(coalesce(p_coupon_code, '')), ''), nullif(trim(coalesce(p_affiliate_code, '')), ''), false, uid,
    encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  select * into o from public.company_orders where id = oid;
  return query select o.number, v_token, o.total_cents;
end;
$$;

-- A stale approval form must never reactivate a suspended company. The existing
-- status transition enforces MFA and records the reason in both audit logs.
create function public.approve_pending_company(p_company uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare current_status public.company_status;
begin
  perform public.require_role(array['admin']::public.app_role[]);
  if char_length(trim(coalesce(p_reason, ''))) not between 5 and 240 then
    raise exception 'Invalid approval reason' using errcode = '22023';
  end if;
  select status into strict current_status from public.companies where id = p_company for update;
  if current_status = 'active' then return; end if;
  if current_status <> 'pending' then raise exception 'Company is not pending' using errcode = '55000'; end if;
  perform public.admin_set_company_status(p_company, 'active', trim(p_reason));
end;
$$;

revoke all on function public.approve_pending_company(uuid, text),
  public.set_store_catalog_only(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.approve_pending_company(uuid, text),
  public.set_store_catalog_only(uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
