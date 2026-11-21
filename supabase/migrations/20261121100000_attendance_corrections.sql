-- V04-12 · Le motif reste dans chaque version du journal d’audit, même après restauration.
alter table public.attendances add column correction_reason text
  check(correction_reason is null or length(btrim(correction_reason)) between 3 and 500);

create function public.correct_attendance(p_church uuid,p_service uuid,p_person uuid,p_present boolean,p_reason text)
returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then raise exception 'Accès refusé' using errcode='42501'; end if;
  if p_present is null or p_reason is null or length(btrim(p_reason)) not between 3 and 500 then
    raise exception 'Motif invalide' using errcode='23514'; end if;
  if not exists(select 1 from public.services where id=p_service and church_id=p_church and archived_at is null)
    then raise exception 'Culte indisponible' using errcode='23514'; end if;
  -- Un ajout ne permet pas d’énumérer les personnes d’une autre église.
  if not exists(select 1 from public.attendances where service_id=p_service and person_id=p_person)
    and not exists(select 1 from public.memberships where church_id=p_church and person_id=p_person and archived_at is null)
    then raise exception 'Personne indisponible' using errcode='42501'; end if;
  if p_present then
    v_id:=public.insert_attendance(p_service,p_person,'manual',public.current_person_id(
      (select community_id from public.services where id=p_service)));
  else
    select id into v_id from public.attendances where service_id=p_service and person_id=p_person for update;
    if v_id is null then raise exception 'Présence indisponible' using errcode='23514'; end if;
  end if;
  update public.attendances set archived_at=case when p_present then null else coalesce(archived_at,now()) end,
    correction_reason=btrim(p_reason) where id=v_id;
  return v_id;
end;
$$;
revoke all on function public.correct_attendance(uuid,uuid,uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.correct_attendance(uuid,uuid,uuid,boolean,text) to authenticated;

-- Une preuve de scan valide peut rétablir une présence retirée : l’unicité et l’audit restent conservés.
create or replace function public.insert_attendance(p_service uuid,p_person uuid,p_method text,p_recorder uuid,p_client uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services; v_id uuid; v_visitor boolean;
begin
  select * into s from public.services where id=p_service and archived_at is null;
  if not found or not public.has_module(s.church_id,'presences') then raise exception 'Culte indisponible' using errcode='check_violation'; end if;
  if not exists(select 1 from public.persons where id=p_person and community_id=s.community_id) then raise exception 'Personne hors communauté' using errcode='check_violation'; end if;
  v_visitor := not exists(select 1 from public.memberships where person_id=p_person and church_id=s.church_id and archived_at is null and is_home_church and status<>'visitor');
  if p_client is not null then
    select id into v_id from public.attendances where church_id=s.church_id and client_id=p_client;
    if found then
      if not exists(select 1 from public.attendances where id=v_id and service_id=p_service and person_id=p_person) then raise exception 'Identifiant de synchronisation déjà utilisé' using errcode='unique_violation'; end if;
      if exists(select 1 from public.attendances where id=v_id and archived_at is null) then return v_id; end if;
    end if;
  end if;
  insert into public.attendances(community_id,church_id,service_id,person_id,method,is_visitor,recorded_by,client_id)
    values(s.community_id,s.church_id,s.id,p_person,p_method,v_visitor,p_recorder,p_client)
    on conflict(service_id,person_id) do update set
      archived_at=null,recorded_at=now(),recorded_by=excluded.recorded_by,
      method=excluded.method,correction_reason=null,
      client_id=coalesce(excluded.client_id,attendances.client_id)
    where attendances.archived_at is not null
    returning id into v_id;
  if v_id is null then select id into v_id from public.attendances where service_id=p_service and person_id=p_person; end if;
  return v_id;
end;
$$;

create or replace function public.scanned_service(
  p_community uuid,
  p_slug text,
  p_service uuid,
  p_user uuid
)
returns table (
  church_name text,
  service_title text,
  starts_at timestamptz,
  timezone text,
  is_visitor boolean,
  already_recorded boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.name,
    s.title,
    s.starts_at,
    c.timezone,
    not exists (
      select 1 from public.memberships m
      where m.person_id = p.id and m.church_id = c.id
        and m.archived_at is null and m.is_home_church and m.status <> 'visitor'
    ),
    exists (
      select 1 from public.attendances a
      where a.service_id = s.id and a.person_id = p.id and a.archived_at is null
    )
  from public.services s
  join kairo.churches c on c.id = s.church_id and c.community_id = s.community_id
  join public.persons p on p.community_id = c.community_id and p.user_id = p_user
  where c.community_id = p_community and c.slug = p_slug and c.archived_at is null
    and s.id = p_service and s.archived_at is null
    and public.has_module(c.id, 'presences')
    and now() between s.starts_at - interval '1 hour' and s.starts_at + interval '3 hours';
$$;

create or replace function public.scanned_children(p_community uuid, p_slug text, p_service uuid, p_user uuid)
returns table(person_id uuid, first_name text, last_name text, already_recorded boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name,
    exists(select 1 from public.attendances a where a.service_id=p_service and a.person_id=p.id and a.archived_at is null)
  from public.scanned_service(p_community,p_slug,p_service,p_user) scan
  join kairo.churches c on c.community_id=p_community and c.slug=p_slug
  join public.persons parent on parent.community_id=p_community and parent.user_id=p_user
  join public.households h on h.church_id=c.id and h.responsible_person_id=parent.id and h.archived_at is null
  join public.household_members hm on hm.household_id=h.id and hm.relation='child' and hm.archived_at is null
  join public.persons p on p.id=hm.person_id
  where exists(select 1 from public.memberships m where m.person_id=p.id and m.church_id=c.id and m.archived_at is null)
  order by p.first_name,p.last_name,p.id;
$$;

create or replace function public.checkin_household(p_church uuid,p_service uuid,p_membership uuid)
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
      exists(select 1 from public.attendances a where a.service_id=p_service and a.person_id=p.id and a.archived_at is null)
    from public.persons p join public.memberships m on m.person_id=p.id and m.church_id=p_church and m.archived_at is null
    where p.id=v_person or exists(
      select 1 from public.household_members anchor
      join public.households h on h.id=anchor.household_id and h.church_id=p_church and h.archived_at is null
      join public.household_members child on child.household_id=h.id and child.archived_at is null
      where anchor.person_id=v_person and anchor.archived_at is null and child.person_id=p.id
    ) order by p.first_name,p.last_name,p.id;
end;
$$;

create or replace function public.record_attendance(p_service uuid,p_person uuid,p_method text default 'manual',p_client uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id=p_service and archived_at is null;
  if not found or not public.can_manage_attendance(s.church_id,p_person) then raise exception 'Accès refusé' using errcode='insufficient_privilege'; end if;
  -- Une modification après le culte exige le chemin de correction et son motif.
  if now() not between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours' then
    raise exception 'Utilisez la correction journalisée' using errcode='23514';
  end if;
  -- Le navigateur ne peut pas affirmer avoir scanné un QR ou une carte : ces méthodes ont un chemin serveur dédié.
  if p_method is distinct from 'manual' then raise exception 'Méthode réservée à une preuve serveur' using errcode='insufficient_privilege'; end if;
  return public.insert_attendance(p_service,p_person,p_method,public.current_person_id(s.community_id),p_client);
end;
$$;
