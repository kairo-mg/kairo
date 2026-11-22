-- V05-03 · Aucune lecture directe : chaque consultation doit laisser une trace sans contenu.
create table public.pastoral_notes (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  membership_id uuid not null,
  author_person_id uuid not null,
  body text not null check (body ~ '[^[:space:]]' and char_length(btrim(body)) <= 10000),
  restricted boolean not null default false,
  legal_hold boolean not null default false,
  erase_after timestamptz,
  created_at timestamptz not null default now(),
  foreign key(community_id,church_id,membership_id) references public.memberships(community_id,church_id,id),
  foreign key(community_id,author_person_id) references public.persons(community_id,id)
);
create index pastoral_notes_community on public.pastoral_notes(community_id);
create index pastoral_notes_church on public.pastoral_notes(church_id);
create index pastoral_notes_member on public.pastoral_notes(membership_id,created_at desc);
create index pastoral_notes_author on public.pastoral_notes(author_person_id);
alter table public.pastoral_notes enable row level security;
revoke all on public.pastoral_notes from public,anon,authenticated,service_role;
create trigger audit after insert or update or delete on public.pastoral_notes
  for each row execute function public.audit_trigger('masque');

-- Ne pas réutiliser in_scope : il ouvre aussi les fiches au super administrateur.
create function public.pastoral_in_tribe(p_membership uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.group_members g join public.tribes t on t.id=g.group_id
  where g.membership_id=p_membership and g.group_type='tribe' and g.status='active'
    and t.archived_at is null
    and public.has_role(g.church_id,array['tribe_leader']::public.app_role[],g.group_id));
$$;
create function public.pastoral_is_responsible(p_church uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select public.has_role(p_church,array['pastor']::public.app_role[]) or exists(
  select 1 from public.member_roles r
  where r.church_id=p_church and r.role in ('tribe_leader','dept_leader') and r.archived_at is null
    and public.has_role(p_church,array[r.role],r.scope_id)
    and ((r.scope_type='tribe' and exists(select 1 from public.tribes t where t.id=r.scope_id and t.archived_at is null))
      or (r.scope_type='department' and exists(select 1 from public.departments d where d.id=r.scope_id and d.archived_at is null))));
$$;
create function public.can_read_pastoral_note(p_membership uuid,p_author uuid,p_restricted boolean)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m where m.id=p_membership
  and public.has_aal2() and public.my_session_is_active() and public.has_module(m.church_id,'pastoral_care')
  and (public.is_principal_pastor(m.church_id)
    or (not p_restricted and m.archived_at is null and (
      public.pastoral_in_tribe(m.id)
      or (p_author=public.current_person_id(m.community_id) and public.pastoral_is_responsible(m.church_id))))));
$$;
create function public.pastoral_note_permissions(p_membership uuid)
returns table(can_read boolean,can_write boolean)
language sql stable security definer set search_path='' as $$
 select
  public.can_read_pastoral_note(m.id,null,false) or exists(
    select 1 from public.pastoral_notes n where n.membership_id=m.id
      and public.can_read_pastoral_note(m.id,n.author_person_id,n.restricted)),
  m.archived_at is null and public.can_read_pastoral_note(m.id,null,false)
 from public.memberships m where m.id=p_membership;
$$;
create function public.create_pastoral_note(p_membership uuid,p_body text) returns uuid
language plpgsql security definer set search_path='' as $$
declare m public.memberships; result uuid;
begin
 select * into m from public.memberships where id=p_membership and archived_at is null;
 if not found or not public.can_read_pastoral_note(m.id,null,false) then
  raise exception 'Accès refusé' using errcode='42501'; end if;
 if p_body is null or p_body !~ '[^[:space:]]' or char_length(btrim(p_body)) > 10000 then
  raise exception 'Note invalide' using errcode='23514'; end if;
 insert into public.pastoral_notes(community_id,church_id,membership_id,author_person_id,body)
 values(m.community_id,m.church_id,m.id,public.current_person_id(m.community_id),btrim(p_body)) returning id into result;
 return result;
end;
$$;
create function public.read_pastoral_notes(p_membership uuid)
returns table(id uuid,body text,created_at timestamptz,author_person_id uuid,restricted boolean)
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.pastoral_note_permissions(p_membership) p where p.can_read) then
  raise exception 'Accès refusé' using errcode='42501'; end if;
 -- Même transaction pour l'audit et la réponse : aucune note ne sort si sa trace échoue.
 return query with readable as materialized (
  select n.* from public.pastoral_notes n where n.membership_id=p_membership
   and public.can_read_pastoral_note(n.membership_id,n.author_person_id,n.restricted)
 ), logged as (
  insert into public.audit_log(community_id,church_id,actor_user_id,actor_person_id,actor_db_role,table_name,row_id,action,masked)
  select n.community_id,n.church_id,auth.uid(),public.current_person_id(n.community_id),
    coalesce(nullif(current_setting('role',true),'none'),session_user),'pastoral_notes',n.id,'read_sensitive',true
  from readable n returning row_id
 ) select n.id,n.body,n.created_at,n.author_person_id,n.restricted from readable n join logged l on l.row_id=n.id
 order by n.created_at desc,n.id;
end;
$$;
revoke all on function public.pastoral_in_tribe(uuid),public.pastoral_is_responsible(uuid),public.can_read_pastoral_note(uuid,uuid,boolean),public.pastoral_note_permissions(uuid),public.create_pastoral_note(uuid,text),public.read_pastoral_notes(uuid) from public,anon,authenticated,service_role;
grant execute on function public.pastoral_note_permissions(uuid),public.create_pastoral_note(uuid,text),public.read_pastoral_notes(uuid) to authenticated;
