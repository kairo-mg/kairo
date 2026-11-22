-- V05-04 · Les résumés des visites sont confidentiels eux aussi : audit sans contenu.
create table public.pastoral_visits (
 id uuid primary key default gen_random_uuid(),
 community_id uuid not null references kairo.communities(id),
 church_id uuid not null,
 membership_id uuid not null,
 author_person_id uuid not null,
 kind text not null check(kind in ('visit','call')),
 happened_on date not null,
 summary text not null check(summary ~ '[^[:space:]]' and char_length(btrim(summary)) <= 5000),
 follow_up text not null default '' check(char_length(follow_up)<=2000),
 created_at timestamptz not null default now(),
 foreign key(community_id,church_id,membership_id) references public.memberships(community_id,church_id,id),
 foreign key(community_id,author_person_id) references public.persons(community_id,id)
);
create index pastoral_visits_community on public.pastoral_visits(community_id);
create index pastoral_visits_church on public.pastoral_visits(church_id);
create index pastoral_visits_member on public.pastoral_visits(membership_id,happened_on desc);
create index pastoral_visits_author on public.pastoral_visits(author_person_id);
alter table public.pastoral_visits enable row level security;
revoke all on public.pastoral_visits from public,anon,authenticated,service_role;
create trigger audit after insert or update or delete on public.pastoral_visits
 for each row execute function public.audit_trigger('masque');

create function public.can_access_pastoral_visits(p_membership uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.memberships m where m.id=p_membership
  and public.has_aal2() and public.my_session_is_active() and public.has_module(m.church_id,'pastoral_care')
  and (public.is_principal_pastor(m.church_id) or (m.archived_at is null and (
    public.has_role(m.church_id,array['pastor']::public.app_role[]) or public.pastoral_in_tribe(m.id)))));
$$;
create function public.create_pastoral_visit(p_membership uuid,p_kind text,p_happened_on date,p_summary text,p_follow_up text default '') returns uuid
language plpgsql security definer set search_path='' as $$
declare m public.memberships; result uuid;
begin
 select * into m from public.memberships where id=p_membership and archived_at is null;
 if not found or not public.can_access_pastoral_visits(m.id) then
  raise exception 'Accès refusé' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('visit','call') or p_happened_on is null
  or p_summary is null or p_summary !~ '[^[:space:]]' or char_length(btrim(p_summary)) > 5000
  or p_follow_up is null or char_length(p_follow_up)>2000 then
  raise exception 'Compte rendu invalide' using errcode='23514'; end if;
 insert into public.pastoral_visits(community_id,church_id,membership_id,author_person_id,kind,happened_on,summary,follow_up)
 values(m.community_id,m.church_id,m.id,public.current_person_id(m.community_id),p_kind,p_happened_on,btrim(p_summary),btrim(p_follow_up)) returning id into result;
 return result;
end;
$$;
create function public.read_pastoral_visits(p_membership uuid)
returns table(id uuid,kind text,happened_on date,summary text,follow_up text,author_person_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 if not public.can_access_pastoral_visits(p_membership) then
  raise exception 'Accès refusé' using errcode='42501'; end if;
 return query with readable as materialized (
  select v.* from public.pastoral_visits v where v.membership_id=p_membership
 ), logged as (
  insert into public.audit_log(community_id,church_id,actor_user_id,actor_person_id,actor_db_role,table_name,row_id,action,masked)
  select v.community_id,v.church_id,auth.uid(),public.current_person_id(v.community_id),
   coalesce(nullif(current_setting('role',true),'none'),session_user),'pastoral_visits',v.id,'read_sensitive',true
  from readable v returning row_id
 ) select v.id,v.kind,v.happened_on,v.summary,v.follow_up,v.author_person_id from readable v join logged l on l.row_id=v.id
 order by v.happened_on desc,v.created_at desc,v.id;
end;
$$;
revoke all on function public.can_access_pastoral_visits(uuid),public.create_pastoral_visit(uuid,text,date,text,text),public.read_pastoral_visits(uuid) from public,anon,authenticated,service_role;
grant execute on function public.can_access_pastoral_visits(uuid),public.create_pastoral_visit(uuid,text,date,text,text),public.read_pastoral_visits(uuid) to authenticated;
