-- V05-16 · Une délégation ouvre une lecture ; elle ne donne ni rôle ni droit d’écrire des notes.
create table public.sensitive_access_grants (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  grantee_membership_id uuid not null,
  scope text not null check(scope in ('pastoral_notes','named_donations')),
  granted_by uuid not null,
  granted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid,
  reason text not null check(reason ~ '[^[:space:]]' and char_length(btrim(reason)) between 3 and 500),
  foreign key(community_id,church_id,grantee_membership_id) references public.memberships(community_id,church_id,id),
  foreign key(community_id,granted_by) references public.persons(community_id,id),
  foreign key(community_id,revoked_by) references public.persons(community_id,id),
  check(expires_at is null or expires_at>granted_at),
  check((revoked_at is null)=(revoked_by is null))
);
create index sensitive_grants_community on public.sensitive_access_grants(community_id);
create index sensitive_grants_church on public.sensitive_access_grants(church_id);
create index sensitive_grants_grantor on public.sensitive_access_grants(granted_by);
create index sensitive_grants_revoker on public.sensitive_access_grants(revoked_by);
create unique index sensitive_grants_unrevoked on public.sensitive_access_grants(church_id,grantee_membership_id,scope) where revoked_at is null;
alter table public.sensitive_access_grants enable row level security;
revoke all on public.sensitive_access_grants from public,anon,authenticated,service_role;
grant select on public.sensitive_access_grants to authenticated;
create policy sensitive_grants_select_principal on public.sensitive_access_grants for select to authenticated
  using(public.is_principal_pastor(church_id) and public.my_session_is_active());
create trigger audit after insert or update or delete on public.sensitive_access_grants
  for each row execute function public.audit_trigger('masque');

create function public.guard_sensitive_grant() returns trigger
language plpgsql set search_path='' as $$
begin
  if tg_op='DELETE' then raise exception 'Historique conservé' using errcode='42501'; end if;
  if old.revoked_at is not null or new.revoked_at is null or new.revoked_by is null
    or (to_jsonb(new)-array['revoked_at','revoked_by']) is distinct from (to_jsonb(old)-array['revoked_at','revoked_by']) then
    raise exception 'Seule la révocation est permise' using errcode='42501'; end if;
  return new;
end;
$$;
revoke all on function public.guard_sensitive_grant() from public,anon,authenticated,service_role;
create trigger guard_sensitive_grant before update or delete on public.sensitive_access_grants for each row execute function public.guard_sensitive_grant();

-- Périmètre du parcours admin existant : compte vérifié, rôle actif et facteur TOTP configuré.
create function public.sensitive_grantee_is_ready(p_membership uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m join public.persons p on p.id=m.person_id
  join auth.users u on u.id=p.user_id
  where m.id=p_membership and m.archived_at is null and u.email_confirmed_at is not null and p.email is not null
    and exists(select 1 from public.member_roles r where r.membership_id=m.id and r.archived_at is null)
    and exists(select 1 from auth.mfa_factors f where f.user_id=p.user_id and f.status='verified' and f.factor_type='totp'));
$$;
revoke all on function public.sensitive_grantee_is_ready(uuid) from public,anon,authenticated,service_role;

create function public.has_sensitive_access(p_church uuid,p_scope text) returns boolean
language sql stable security definer set search_path='' as $$
  select public.has_aal2() and public.my_session_is_active()
    and p_scope in ('pastoral_notes','named_donations')
    and public.has_module(p_church,case p_scope when 'pastoral_notes' then 'pastoral_care' else 'donations' end)
    and (case p_scope
      when 'pastoral_notes' then public.is_principal_pastor(p_church)
      when 'named_donations' then public.has_role(p_church,array['treasurer']::public.app_role[])
      else false end
    or exists(select 1 from public.sensitive_access_grants g
      join public.memberships m on m.id=g.grantee_membership_id
      join public.persons p on p.id=m.person_id
      join kairo.churches c on c.id=g.church_id
      join kairo.communities co on co.id=g.community_id
      where g.church_id=p_church and g.scope=p_scope and p.user_id=auth.uid()
        and public.sensitive_grantee_is_ready(m.id) and g.revoked_at is null and (g.expires_at is null or g.expires_at>now())
        and c.archived_at is null and co.archived_at is null and co.status='active'));
$$;

create function public.grant_sensitive_access(p_church uuid,p_membership uuid,p_scope text,p_reason text,p_expires_at timestamptz default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare m public.memberships; result uuid;
begin
  if not public.is_principal_pastor(p_church) or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode='42501'; end if;
  select * into m from public.memberships where id=p_membership and church_id=p_church and archived_at is null;
  if not found then raise exception 'Personne indisponible' using errcode='42501'; end if;
  if not public.sensitive_grantee_is_ready(m.id) then raise exception 'Compte administrateur à configurer' using errcode='23514'; end if;
  if p_scope is null or p_scope not in ('pastoral_notes','named_donations')
    or p_reason is null or p_reason !~ '[^[:space:]]' or char_length(btrim(p_reason)) not between 3 and 500
    or (p_expires_at is not null and p_expires_at<=now()) then
    raise exception 'Délégation invalide' using errcode='23514'; end if;
  if not public.has_module(p_church,case p_scope when 'pastoral_notes' then 'pastoral_care' else 'donations' end) then
    raise exception 'Module indisponible' using errcode='42501'; end if;
  insert into public.sensitive_access_grants(community_id,church_id,grantee_membership_id,scope,granted_by,reason,expires_at)
  values(m.community_id,m.church_id,m.id,p_scope,public.current_person_id(m.community_id),btrim(p_reason),p_expires_at)
  returning id into result;
  return result;
end;
$$;
create function public.revoke_sensitive_access(p_grant uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare g public.sensitive_access_grants;
begin
  select * into g from public.sensitive_access_grants where id=p_grant for update;
  if not found or not public.is_principal_pastor(g.church_id) or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode='42501'; end if;
  if g.revoked_at is not null then return false; end if;
  -- Une révocation fonctionne aussi quand le module a été fermé ou la personne archivée.
  update public.sensitive_access_grants set revoked_at=now(),revoked_by=public.current_person_id(g.community_id) where id=g.id;
  return true;
end;
$$;

-- Préserver explicitement le droit d’ajout du lot 12 : une lecture déléguée n’y suffit pas.
create function public.can_write_pastoral_note(p_membership uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.memberships m where m.id=p_membership and m.archived_at is null
    and public.has_aal2() and public.my_session_is_active() and public.has_module(m.church_id,'pastoral_care')
    and (public.is_principal_pastor(m.church_id) or public.pastoral_in_tribe(m.id)));
$$;
create or replace function public.can_read_pastoral_note(p_membership uuid,p_author uuid,p_restricted boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m where m.id=p_membership
  and public.has_aal2() and public.my_session_is_active() and public.has_module(m.church_id,'pastoral_care')
  and (public.is_principal_pastor(m.church_id)
    or (not p_restricted and m.archived_at is null and (
      public.has_sensitive_access(m.church_id,'pastoral_notes') or public.pastoral_in_tribe(m.id)
      or (p_author=public.current_person_id(m.community_id) and public.pastoral_is_responsible(m.church_id))))));
$$;
create or replace function public.pastoral_note_permissions(p_membership uuid)
returns table(can_read boolean,can_write boolean)
language sql stable security definer set search_path='' as $$
 select public.can_read_pastoral_note(m.id,null,false) or exists(
    select 1 from public.pastoral_notes n where n.membership_id=m.id
      and public.can_read_pastoral_note(m.id,n.author_person_id,n.restricted)),
    public.can_write_pastoral_note(m.id)
 from public.memberships m where m.id=p_membership;
$$;

create or replace function public.create_pastoral_note(p_membership uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare m public.memberships; result uuid;
begin
 select * into m from public.memberships where id=p_membership and archived_at is null;
 if not found or not public.can_write_pastoral_note(m.id) then
  raise exception 'Accès refusé' using errcode='42501'; end if;
 if p_body is null or p_body !~ '[^[:space:]]' or char_length(btrim(p_body)) > 10000 then
  raise exception 'Note invalide' using errcode='23514'; end if;
 insert into public.pastoral_notes(community_id,church_id,membership_id,author_person_id,body)
 values(m.community_id,m.church_id,m.id,public.current_person_id(m.community_id),btrim(p_body)) returning id into result;
 return result;
end;
$$;

-- Projection dédiée : une délégation de notes ne rend pas les fiches complètes lisibles.
create function public.sensitive_notes_directory(p_church uuid,p_query text default '',p_membership uuid default null)
returns table(membership_id uuid,first_name text,last_name text)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_sensitive_access(p_church,'pastoral_notes') then raise exception 'Accès refusé' using errcode='42501'; end if;
  if p_query is null or char_length(p_query)>100 then raise exception 'Recherche invalide' using errcode='23514'; end if;
  return query select m.id,p.first_name,p.last_name from public.memberships m join public.persons p on p.id=m.person_id
    where m.church_id=p_church and m.archived_at is null
      and (p_membership is null or m.id=p_membership)
      and (p_query='' or position(lower(p_query) in lower(p.first_name||' '||p.last_name))>0)
    order by p.last_name,p.first_name,m.id limit 50;
end;
$$;
create function public.sensitive_access_recipients(p_grant uuid)
returns table(email text,first_name text,grantee_name text,scope text,revoked boolean,expires_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare g public.sensitive_access_grants;
begin
  select * into g from public.sensitive_access_grants where id=p_grant;
  if not found or not public.is_principal_pastor(g.church_id) or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode='42501'; end if;
  return query select distinct p.email,p.first_name,target.first_name||' '||target.last_name,g.scope,g.revoked_at is not null,g.expires_at
    from public.persons p cross join public.memberships tm join public.persons target on target.id=tm.person_id
    where tm.id=g.grantee_membership_id and p.email is not null and (
      p.id=target.id or exists(select 1 from public.member_roles r join public.memberships m on m.id=r.membership_id
        where m.person_id=p.id and m.church_id=g.church_id and m.archived_at is null
          and r.role='pastor' and r.is_lead and r.archived_at is null));
end;
$$;
revoke all on function public.has_sensitive_access(uuid,text),public.grant_sensitive_access(uuid,uuid,text,text,timestamptz),public.revoke_sensitive_access(uuid),public.can_write_pastoral_note(uuid),public.sensitive_notes_directory(uuid,text,uuid),public.sensitive_access_recipients(uuid) from public,anon,authenticated,service_role;
grant execute on function public.has_sensitive_access(uuid,text),public.grant_sensitive_access(uuid,uuid,text,text,timestamptz),public.revoke_sensitive_access(uuid),public.sensitive_notes_directory(uuid,text,uuid),public.sensitive_access_recipients(uuid) to authenticated;
