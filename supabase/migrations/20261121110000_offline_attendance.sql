-- V04-09 · Un reçu immuable protège aussi les envois dont l’accusé de réception a été perdu.
alter table public.attendances add constraint attendances_scope_id unique(community_id,church_id,id);
create table public.attendance_sync_receipts (
  id uuid primary key,
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  service_id uuid not null,
  person_id uuid not null,
  recorded_by uuid not null,
  attendance_id uuid not null,
  created_at timestamptz not null default now(),
  foreign key(community_id,church_id,service_id) references public.services(community_id,church_id,id),
  foreign key(community_id,person_id) references public.persons(community_id,id),
  foreign key(community_id,recorded_by) references public.persons(community_id,id),
  foreign key(community_id,church_id,attendance_id) references public.attendances(community_id,church_id,id)
);
create index attendance_sync_receipts_community on public.attendance_sync_receipts(community_id);
create index attendance_sync_receipts_church on public.attendance_sync_receipts(church_id);
create index attendance_sync_receipts_service on public.attendance_sync_receipts(service_id);
create index attendance_sync_receipts_person on public.attendance_sync_receipts(person_id);
create index attendance_sync_receipts_recorder on public.attendance_sync_receipts(recorded_by);
create index attendance_sync_receipts_attendance on public.attendance_sync_receipts(attendance_id);
alter table public.attendance_sync_receipts enable row level security;
-- Aucune lecture ni écriture directe : les reçus sont internes aux fonctions de synchronisation.
revoke all on public.attendance_sync_receipts from public,anon,authenticated,service_role;
create trigger audit after insert or update or delete on public.attendance_sync_receipts
  for each row execute function public.audit_trigger();

create function public.offline_attendance_directory(p_church uuid,p_service uuid)
returns table(person_id uuid,first_name text,last_name text,household_ids uuid[],present boolean)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') or not public.my_session_is_active() then raise exception 'Accès refusé' using errcode='42501'; end if;
  if not exists(select 1 from public.services where id=p_service and church_id=p_church and archived_at is null)
    then raise exception 'Culte indisponible' using errcode='23514'; end if;
  return query select p.id,p.first_name,p.last_name,
    array(select hm.household_id from public.household_members hm join public.households h on h.id=hm.household_id
      where hm.person_id=p.id and hm.church_id=p_church and hm.archived_at is null and h.archived_at is null
      order by hm.household_id),
    exists(select 1 from public.attendances a where a.service_id=p_service and a.person_id=p.id and a.archived_at is null)
    from public.memberships m join public.persons p on p.id=m.person_id
    where m.church_id=p_church and m.archived_at is null
    order by p.last_name,p.first_name,p.id;
end;
$$;

create function public.sync_offline_attendance(p_church uuid,p_service uuid,p_person uuid,p_client uuid,p_reason text default null)
returns uuid
language plpgsql security definer set search_path='' as $$
declare s public.services; receipt public.attendance_sync_receipts; v_actor uuid; v_attendance uuid;
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') or not public.my_session_is_active() then raise exception 'Accès refusé' using errcode='42501'; end if;
  if p_client is null then raise exception 'Identifiant requis' using errcode='23514'; end if;
  v_actor:=public.current_person_id((select community_id from kairo.churches where id=p_church));
  -- Deux onglets peuvent envoyer le même UUID ensemble : le second relit le reçu du premier.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_client::text,0));
  select * into receipt from public.attendance_sync_receipts where id=p_client;
  if found then
    if receipt.church_id is distinct from p_church or receipt.service_id is distinct from p_service or receipt.person_id is distinct from p_person or receipt.recorded_by is distinct from v_actor then
      raise exception 'Identifiant déjà utilisé' using errcode='42501'; end if;
    -- Ne jamais rétablir ici une présence retirée après le premier envoi.
    return receipt.attendance_id;
  end if;
  select * into s from public.services where id=p_service and church_id=p_church and archived_at is null;
  if not found then raise exception 'Culte indisponible' using errcode='23514'; end if;
  if not exists(select 1 from public.memberships where church_id=p_church and person_id=p_person and archived_at is null)
    then raise exception 'Personne indisponible' using errcode='42501'; end if;
  if now() between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours' then
    v_attendance:=public.record_attendance(p_service,p_person,'manual');
  else
    -- Une heure déclarée par le navigateur n’est jamais une preuve physique ni une autorisation.
    if p_reason is null then raise exception 'Motif de correction requis' using errcode='23514'; end if;
    v_attendance:=public.correct_attendance(p_church,p_service,p_person,true,p_reason);
  end if;
  insert into public.attendance_sync_receipts(id,community_id,church_id,service_id,person_id,recorded_by,attendance_id)
    values(p_client,s.community_id,p_church,p_service,p_person,v_actor,v_attendance);
  return v_attendance;
end;
$$;
revoke all on function public.offline_attendance_directory(uuid,uuid),public.sync_offline_attendance(uuid,uuid,uuid,uuid,text)
  from public,anon,authenticated,service_role;
grant execute on function public.offline_attendance_directory(uuid,uuid),public.sync_offline_attendance(uuid,uuid,uuid,uuid,text) to authenticated;
