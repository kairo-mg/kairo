-- V05-15 · Une déclaration ne contient aucun motif libre : seules les dates sont nécessaires.
create function public.can_follow_absence(p_membership uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.memberships m
    where m.id=p_membership and m.archived_at is null
      and public.my_session_is_active() and public.has_aal2()
      and public.has_module(m.church_id,'pastoral_care')
      and (public.has_role(m.church_id,array['pastor']::public.app_role[]) or public.pastoral_in_tribe(m.id))
  );
$$;
revoke all on function public.can_follow_absence(uuid) from public,anon,authenticated,service_role;
grant execute on function public.can_follow_absence(uuid) to authenticated;

create function public.can_manage_absence_notice(p_membership uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.memberships m join kairo.churches c on c.id=m.church_id
    where m.id=p_membership and m.archived_at is null and c.archived_at is null
      and m.person_id=public.current_person_id(m.community_id)
      and public.my_session_is_active() and public.has_module(c.id,'pastoral_care'));
$$;
revoke all on function public.can_manage_absence_notice(uuid) from public,anon,authenticated,service_role;
grant execute on function public.can_manage_absence_notice(uuid) to authenticated;

create table public.absence_notices (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  membership_id uuid not null,
  person_id uuid not null,
  starts_on date not null check(isfinite(starts_on)),
  ends_on date not null check(isfinite(ends_on)),
  kind text not null check(kind in ('absence','travel')),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  check(ends_on>=starts_on),
  foreign key(community_id,church_id,membership_id) references public.memberships(community_id,church_id,id),
  foreign key(community_id,person_id) references public.persons(community_id,id)
);
create index absence_notices_membership on public.absence_notices(membership_id);
create index absence_notices_person on public.absence_notices(person_id);
create index absence_notices_church on public.absence_notices(community_id,church_id);
alter table public.absence_notices enable row level security;
revoke all on public.absence_notices from public,anon,authenticated,service_role;
grant select on public.absence_notices to authenticated;
create policy absence_notices_select_scope on public.absence_notices for select to authenticated using (
  public.my_session_is_active() and public.has_module(church_id,'pastoral_care') and (
    public.can_manage_absence_notice(membership_id) or public.can_follow_absence(membership_id)
  )
);
create trigger audit after insert or update or delete on public.absence_notices
  for each row execute function public.audit_trigger('masque');

create function public.create_absence_notice(p_membership uuid,p_starts_on date,p_ends_on date,p_kind text) returns uuid
language plpgsql security definer set search_path='' as $$
declare m public.memberships; result uuid;
begin
  select member.* into m from public.memberships member join kairo.churches c on c.id=member.church_id
  where member.id=p_membership and member.archived_at is null and c.archived_at is null
    and member.person_id=public.current_person_id(member.community_id);
  if not found or not public.my_session_is_active() or not public.has_module(m.church_id,'pastoral_care') then
    raise exception 'Accès refusé' using errcode='42501';
  end if;
  if p_starts_on is null or p_ends_on is null or not isfinite(p_starts_on) or not isfinite(p_ends_on)
    or p_ends_on<p_starts_on or p_kind is null or p_kind not in ('absence','travel') then
    raise exception 'Dates invalides' using errcode='23514';
  end if;
  insert into public.absence_notices(community_id,church_id,membership_id,person_id,starts_on,ends_on,kind)
    values(m.community_id,m.church_id,m.id,m.person_id,p_starts_on,p_ends_on,p_kind) returning id into result;
  return result;
end;
$$;
create function public.cancel_absence_notice(p_notice uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare n public.absence_notices;
begin
  select * into n from public.absence_notices where id=p_notice for update;
  if not found or not public.can_manage_absence_notice(n.membership_id)
    or not public.my_session_is_active() or not public.has_module(n.church_id,'pastoral_care') then
    raise exception 'Accès refusé' using errcode='42501';
  end if;
  if n.archived_at is not null then return false; end if;
  update public.absence_notices set archived_at=now() where id=n.id;
  return true;
end;
$$;
revoke all on function public.create_absence_notice(uuid,date,date,text),public.cancel_absence_notice(uuid) from public,anon,authenticated,service_role;
grant execute on function public.create_absence_notice(uuid,date,date,text),public.cancel_absence_notice(uuid) to authenticated;

-- Les noms d’église passent par une projection de ses seuls rattachements actifs.
create function public.my_absence_churches(p_community uuid)
returns table(membership_id uuid,church_id uuid,name text,timezone text)
language sql stable security definer set search_path='' as $$
  select m.id,c.id,c.name,c.timezone from public.memberships m join kairo.churches c on c.id=m.church_id
  where m.community_id=p_community and m.person_id=public.current_person_id(p_community)
    and m.archived_at is null and c.archived_at is null
    and public.my_session_is_active() and public.has_module(c.id,'pastoral_care')
  order by c.name,m.id;
$$;
revoke all on function public.my_absence_churches(uuid) from public,anon,authenticated,service_role;
grant execute on function public.my_absence_churches(uuid) to authenticated;
