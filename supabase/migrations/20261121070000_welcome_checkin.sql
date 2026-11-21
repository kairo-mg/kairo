-- V04-08 · L’accueil reçoit des projections minimales, pas les lignes complètes.
-- Les droits personnels (sa propre fiche, ses enfants) et les autres rôles restent indépendants.
create or replace function public.in_scope(p_membership uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.id = p_membership
      and (
        public.has_role(m.church_id, array['pastor', 'super_admin']::public.app_role[])
        or exists (
          select 1 from public.group_members g
          where g.membership_id = m.id and g.group_type = 'tribe' and g.status = 'active'
            and public.has_role(m.church_id, array['tribe_leader']::public.app_role[], g.group_id)
        )
        -- Le responsable de département : les membres actifs et les demandes en attente de SON département
        or exists (
          select 1 from public.group_members g
          where g.membership_id = m.id and g.group_type = 'department' and g.status in ('pending', 'active')
            and public.has_role(m.church_id, array['dept_leader']::public.app_role[], g.group_id)
        )
      )
  );
$$;
create or replace function public.can_read_household(p_household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.households h
    where h.id = p_household
      and (
        h.responsible_person_id = public.current_person_id(h.community_id)
        or public.has_role(h.church_id, array['pastor', 'super_admin']::public.app_role[])
      )
  );
$$;

create function public.welcome_directory(p_church uuid,p_membership uuid default null,p_query text default '')
returns table(membership_id uuid,person_id uuid,first_name text,last_name text,email text,phone text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode='42501';
  end if;
  if p_query is null or length(p_query)>100 then raise exception 'Recherche invalide' using errcode='23514'; end if;
  return query
    select m.id,p.id,p.first_name,p.last_name,p.email,p.phone
    from public.memberships m join public.persons p on p.id=m.person_id
    where m.church_id=p_church and m.archived_at is null
      and (p_membership is null or m.id=p_membership)
      -- Comme la recherche existante, chaque mot compte, sans ordre ni accents imposés.
      and not exists (
        select 1 from regexp_split_to_table(
          regexp_replace(normalize(lower(btrim(p_query)),NFD),U&'[\0300-\036f]','','g'), E'\\s+'
        ) as words(word)
        where word<>'' and position(word in regexp_replace(
          normalize(lower(p.first_name||' '||p.last_name),NFD),U&'[\0300-\036f]','','g'
        ))=0
      )
    order by p.last_name,p.first_name,m.id;
end;
$$;

create function public.checkin_household(p_church uuid,p_service uuid,p_membership uuid)
returns table(person_id uuid,first_name text,last_name text,already_recorded boolean)
language plpgsql stable security definer set search_path='' as $$
declare v_person uuid;
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then raise exception 'Accès refusé' using errcode='42501'; end if;
  if not exists(select 1 from public.services s where s.id=p_service and s.church_id=p_church and s.archived_at is null)
    then raise exception 'Culte indisponible' using errcode='23514'; end if;
  select m.person_id into v_person from public.memberships m
    where m.id=p_membership and m.church_id=p_church and m.archived_at is null;
  if v_person is null then raise exception 'Fiche indisponible' using errcode='42501'; end if;
  return query
    select distinct p.id,p.first_name,p.last_name,
      exists(select 1 from public.attendances a where a.service_id=p_service and a.person_id=p.id)
    from public.persons p join public.memberships m on m.person_id=p.id and m.church_id=p_church and m.archived_at is null
    where p.id=v_person or exists(
      select 1 from public.household_members anchor
      join public.households h on h.id=anchor.household_id and h.church_id=p_church and h.archived_at is null
      join public.household_members child on child.household_id=h.id and child.archived_at is null
      where anchor.person_id=v_person and anchor.archived_at is null and child.person_id=p.id
    ) order by p.first_name,p.last_name,p.id;
end;
$$;

create function public.record_checkin_family(p_church uuid,p_service uuid,p_membership uuid,p_people uuid[])
returns integer
language plpgsql security definer set search_path='' as $$
declare v_person uuid; v_count integer:=0;
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then raise exception 'Accès refusé' using errcode='42501'; end if;
  if p_people is null or cardinality(p_people)=0 or cardinality(p_people)>30 then
    raise exception 'Sélection invalide' using errcode='23514'; end if;
  if not exists(select 1 from public.services s where s.id=p_service and s.church_id=p_church and s.archived_at is null
      and now() between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours') then
    raise exception 'Culte indisponible' using errcode='23514'; end if;
  -- Valider tout le foyer avant d’écrire : aucune présence partielle en cas de refus.
  foreach v_person in array p_people loop
    if v_person is null or not exists(select 1 from public.checkin_household(p_church,p_service,p_membership) f where f.person_id=v_person)
      then raise exception 'Personne hors du foyer' using errcode='42501'; end if;
  end loop;
  for v_person in select distinct unnest(p_people) loop
    perform public.record_attendance(p_service,v_person,'manual');
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.welcome_directory(uuid,uuid,text),public.checkin_household(uuid,uuid,uuid),
  public.record_checkin_family(uuid,uuid,uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.welcome_directory(uuid,uuid,text),public.checkin_household(uuid,uuid,uuid),
  public.record_checkin_family(uuid,uuid,uuid,uuid[]) to authenticated;

-- Une fiche minimale ne doit pas laisser un second chemin vers ses groupes personnels.
alter policy group_members_select_staff on public.group_members
  using (public.has_role(church_id,array['pastor','super_admin']::public.app_role[]));

-- La même horloge SQL borne la liste et l'écriture, indépendamment de l'heure de la tablette.
create function public.checkin_services(p_church uuid)
returns table(id uuid,title text,starts_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then raise exception 'Accès refusé' using errcode='42501'; end if;
  return query select s.id,s.title,s.starts_at from public.services s
    where s.church_id=p_church and s.archived_at is null
      and now() between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours'
    order by s.starts_at,s.id;
end;
$$;
revoke all on function public.checkin_services(uuid) from public,anon,authenticated,service_role;
grant execute on function public.checkin_services(uuid) to authenticated;
