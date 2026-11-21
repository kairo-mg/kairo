-- V04-11 · Agrégats et liste de pointage minimale : aucune naissance ni coordonnée dans le résultat.
create function public.attendance_summary(p_church uuid,p_service uuid)
returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then raise exception 'Accès refusé' using errcode='42501'; end if;
  if not exists(select 1 from public.services where id=p_service and church_id=p_church and archived_at is null)
    then raise exception 'Culte indisponible' using errcode='23514'; end if;
  -- Les enfants sont le sous-ensemble inscrit comme enfant dans un foyer actif.
  -- Membres et visiteurs forment ensemble le total, enfants compris.
  with roster as (
    select a.person_id,p.first_name,p.last_name,a.is_visitor,a.archived_at,
      exists(select 1 from public.household_members hm join public.households h on h.id=hm.household_id
        where hm.person_id=p.id and hm.relation='child' and hm.archived_at is null
          and h.community_id=a.community_id and h.archived_at is null) as is_child
    from public.attendances a join public.persons p on p.id=a.person_id
    where a.church_id=p_church and a.service_id=p_service
  ) select jsonb_build_object(
    'total',count(*) filter(where archived_at is null),
    'members',count(*) filter(where archived_at is null and not is_visitor),
    'visitors',count(*) filter(where archived_at is null and is_visitor),
    'children',count(*) filter(where archived_at is null and is_child),
    'people',coalesce(jsonb_agg(jsonb_build_object('personId',person_id,'firstName',first_name,'lastName',last_name,
      'present',archived_at is null) order by last_name,first_name,person_id),'[]'::jsonb)
  ) into v_result from roster;
  return v_result;
end;
$$;
revoke all on function public.attendance_summary(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.attendance_summary(uuid,uuid) to authenticated;

-- Les corrections restent possibles après le culte. Le pointage ordinaire conserve sa fenêtre physique.
create function public.attendance_services(p_church uuid)
returns table(id uuid,title text,starts_at timestamptz,is_open boolean)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then raise exception 'Accès refusé' using errcode='42501'; end if;
  return query select s.id,s.title,s.starts_at,
    now() between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours'
    from public.services s where s.church_id=p_church and s.archived_at is null
      and s.starts_at between now()-interval '90 days' and now()+interval '1 hour'
    order by (now() between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours') desc,s.starts_at desc;
end;
$$;
revoke all on function public.attendance_services(uuid) from public,anon,authenticated,service_role;
grant execute on function public.attendance_services(uuid) to authenticated;
