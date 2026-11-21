-- V04-10 · L’église d’origine reçoit une attestation minimale, jamais les présences de l’autre église.
create function public.attendance_visits(p_church uuid,p_membership uuid)
returns table(person_id uuid,visited_on date,church_name text)
language plpgsql stable security definer set search_path='' as $$
declare v_person uuid; v_timezone text;
begin
  -- Le rôle accueil conserve strictement la projection nom/contact décidée au lot 9.
  if not public.in_scope(p_membership) or not public.has_module(p_church,'presences') then
    raise exception 'Accès refusé' using errcode='42501';
  end if;
  select m.person_id,c.timezone into v_person,v_timezone
    from public.memberships m join kairo.churches c on c.id=m.church_id
    where m.id=p_membership and m.church_id=p_church and m.is_home_church and m.archived_at is null;
  if v_person is null then raise exception 'Accès refusé' using errcode='42501'; end if;
  return query
    select distinct a.person_id,(s.starts_at at time zone v_timezone)::date,c.name
    from public.attendances a
    join public.services s on s.id=a.service_id and s.archived_at is null
    join kairo.churches c on c.id=a.church_id
    join public.memberships home on home.id=p_membership and home.community_id=a.community_id
    where a.person_id=v_person and a.church_id<>p_church and a.archived_at is null
      and public.has_module(a.church_id,'presences')
      and s.starts_at>=now()-interval '90 days' and s.starts_at<=now()
    order by (s.starts_at at time zone v_timezone)::date desc,c.name;
end;
$$;
revoke all on function public.attendance_visits(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.attendance_visits(uuid,uuid) to authenticated;
