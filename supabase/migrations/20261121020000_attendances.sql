-- V04-02 · Une présence appartient au lieu du culte, même pour une personne de passage.
create table public.attendances (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  service_id uuid not null,
  person_id uuid not null,
  method text not null check (method in ('qr_screen','member_card','manual')),
  is_visitor boolean not null,
  recorded_by uuid,
  recorded_at timestamptz not null default now(),
  client_id uuid,
  archived_at timestamptz,
  foreign key (community_id,church_id,service_id) references public.services(community_id,church_id,id),
  foreign key (community_id,person_id) references public.persons(community_id,id),
  foreign key (community_id,recorded_by) references public.persons(community_id,id),
  unique(service_id,person_id),
  unique(church_id,client_id)
);
create index attendances_person on public.attendances(person_id);
create index attendances_recorder on public.attendances(recorded_by);
create index attendances_community on public.attendances(community_id);
create index attendances_church on public.attendances(church_id);
create function public.can_manage_attendance(p_church uuid,p_person uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role(p_church,array['pastor','super_admin','welcome']::public.app_role[]) or exists (
    select 1 from public.group_members gm join public.memberships m on m.id=gm.membership_id
    where m.person_id=p_person and m.church_id=p_church and m.archived_at is null
      and gm.group_type='tribe' and gm.status='active'
      and public.has_role(p_church,array['tribe_leader']::public.app_role[],gm.group_id)
  );
$$;
alter table public.attendances enable row level security;
create policy attendances_read on public.attendances for select to authenticated using (
  public.has_module(church_id,'presences') and (
    person_id=public.current_person_id(community_id)
    or public.is_household_responsible_for(person_id)
    or public.can_manage_attendance(church_id,person_id)
  )
);
grant select on public.attendances to authenticated;
revoke all on public.attendances from anon;
revoke insert,update,delete,truncate,references,trigger on public.attendances from authenticated;
create trigger audit after insert or update or delete on public.attendances for each row execute function public.audit_trigger();

-- Fonction interne : ses appelants vérifient soit le rôle d'accueil, soit une preuve QR côté serveur.
-- La contrainte d'unicité protège aussi deux requêtes simultanées ; un nouvel envoi rend le même identifiant.
create function public.insert_attendance(p_service uuid,p_person uuid,p_method text,p_recorder uuid,p_client uuid default null) returns uuid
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
      return v_id;
    end if;
  end if;
  insert into public.attendances(community_id,church_id,service_id,person_id,method,is_visitor,recorded_by,client_id)
    values(s.community_id,s.church_id,s.id,p_person,p_method,v_visitor,p_recorder,p_client)
    on conflict(service_id,person_id) do nothing returning id into v_id;
  if v_id is null then select id into v_id from public.attendances where service_id=p_service and person_id=p_person; end if;
  return v_id;
end;
$$;
create function public.record_attendance(p_service uuid,p_person uuid,p_method text default 'manual',p_client uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id=p_service and archived_at is null;
  if not found or not public.can_manage_attendance(s.church_id,p_person) then raise exception 'Accès refusé' using errcode='insufficient_privilege'; end if;
  -- Le navigateur ne peut pas affirmer avoir scanné un QR ou une carte : ces méthodes ont un chemin serveur dédié.
  if p_method is distinct from 'manual' then raise exception 'Méthode réservée à une preuve serveur' using errcode='insufficient_privilege'; end if;
  return public.insert_attendance(p_service,p_person,p_method,public.current_person_id(s.community_id),p_client);
end;
$$;
create function public.record_proven_attendance(p_service uuid,p_person uuid,p_actor uuid,p_scanned_at timestamptz) returns uuid
language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id=p_service and archived_at is null;
  if not found or p_scanned_at is null or p_scanned_at>now() or p_scanned_at<=now()-interval '20 minutes'
    or now()<s.starts_at-interval '1 hour' or now()>s.starts_at+interval '3 hours'
    or not public.has_module(s.church_id,'presences') then return null; end if;
  if p_actor is distinct from p_person and not exists(
    select 1 from public.households h join public.household_members hm on hm.household_id=h.id
    where h.responsible_person_id=p_actor and hm.person_id=p_person and hm.relation='child'
      and h.church_id=s.church_id and h.archived_at is null and hm.archived_at is null
  ) then raise exception 'Enfant hors de ce foyer' using errcode='insufficient_privilege'; end if;
  return public.insert_attendance(p_service,p_person,'qr_screen',p_actor);
end;
$$;
revoke all on function public.can_manage_attendance(uuid,uuid),public.insert_attendance(uuid,uuid,text,uuid,uuid),public.record_attendance(uuid,uuid,text,uuid),public.record_proven_attendance(uuid,uuid,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.can_manage_attendance(uuid,uuid),public.record_attendance(uuid,uuid,text,uuid) to authenticated;
grant execute on function public.record_proven_attendance(uuid,uuid,uuid,timestamptz) to service_role;
