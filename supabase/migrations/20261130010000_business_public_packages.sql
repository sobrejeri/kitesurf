begin;

-- Published packages are read-only offers. No changes to orders, grants or payment flows.
CREATE OR REPLACE FUNCTION public.public_store_catalog(p_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid := public.company_published_id(p_slug); today date := (now() at time zone 'America/Fortaleza')::date; result jsonb;
begin
  if cid is null then raise exception 'Store not available' using errcode = 'P0002'; end if;
  select jsonb_build_object(
    'store', (select jsonb_build_object('name', s.name, 'slogan', s.slogan, 'whatsapp', s.whatsapp, 'accent', s.accent, 'slug', s.public_slug) from public.company_store_settings s where s.company_id = cid),
    'units', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'city', u.city, 'address', u.address, 'opens', to_char(u.opens, 'HH24:MI'), 'closes', to_char(u.closes, 'HH24:MI')) order by u.name)
        from public.company_units u where u.company_id = cid and u.active), '[]'),
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', sv.id, 'name', sv.name, 'minutes', sv.minutes, 'capacity', sv.capacity, 'description', sv.description,
        'units', (select coalesce(jsonb_agg(jsonb_build_object('unit_id', us.unit_id, 'price_cents', public.company_service_price_cents(sv.id, us.unit_id, today), 'place', us.place, 'weekdays', us.weekdays,
            'instructors', (select coalesce(jsonb_agg(jsonb_build_object('id', l.instructor_id, 'first_name', split_part(pr.full_name, ' ', 1)) order by pr.full_name), '[]')
                from public.company_unit_service_instructors usi join public.company_instructor_links l on l.id = usi.link_id and l.status = 'active'
                join public.instructors i on i.id = l.instructor_id and i.status = 'approved' join public.profiles pr on pr.id = i.id
                where usi.service_id = sv.id and usi.unit_id = us.unit_id)) order by us.unit_id), '[]')
            from public.company_unit_services us join public.company_units uu on uu.id = us.unit_id and uu.active
            where us.service_id = sv.id and us.active and public.company_service_price_cents(sv.id, us.unit_id, today) is not null)) order by sv.name)
        from public.company_services sv where sv.company_id = cid and sv.active), '[]'),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object('id', pk.id, 'name', pk.name, 'service_name', sv.name,
        'lessons', pk.lessons, 'price_cents', pk.price_cents, 'valid_days', pk.valid_days) order by pk.name, pk.id)
      from public.company_packages pk
      join public.company_services sv on sv.id = pk.service_id and sv.company_id = cid and sv.active
      where pk.company_id = cid and pk.active
        and exists (
          select 1 from public.company_unit_services us
          join public.company_units u on u.id = us.unit_id and u.company_id = cid and u.active
          where us.service_id = sv.id and us.active
            and public.company_service_price_cents(sv.id, us.unit_id, today) is not null
        )
    ), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'category', p.category, 'price_cents', p.price_cents,
        'units', (select coalesce(jsonb_agg(jsonb_build_object('unit_id', u.id, 'available', coalesce(b.qty, 0) > 0) order by u.name), '[]')
            from public.company_units u left join public.company_stock_balances b on b.unit_id = u.id and b.product_id = p.id where u.company_id = cid and u.active)) order by p.name)
        from public.company_products p where p.company_id = cid and p.active), '[]'),
    'rentals', coalesce((select jsonb_agg(jsonb_build_object('type', t.type, 'cents_per_hour', t.cents,
        'units', (select coalesce(jsonb_agg(jsonb_build_object('unit_id', u.id, 'available', (select count(*) from public.company_equipment e where e.unit_id = u.id and e.type = t.type and public.company_equipment_status(e.id) = 'available')::integer) order by u.name), '[]')
            from public.company_units u where u.company_id = cid and u.active)) order by t.type)
        from (select distinct on (r.type) r.type, r.cents_per_hour as cents from public.company_rental_rates r where r.company_id = cid and r.from_date <= today order by r.type, r.from_date desc) t
        where exists (select 1 from public.company_equipment e where e.company_id = cid and e.type = t.type and not e.retired)), '[]')
  ) into result;
  return result;
end;
$function$;

notify pgrst, 'reload schema';
commit;
