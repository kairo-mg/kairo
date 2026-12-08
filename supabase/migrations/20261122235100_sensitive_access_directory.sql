-- V05-17 · La liste décrit les sources réelles sans accorder de droit supplémentaire.
create function public.sensitive_access_candidates(p_church uuid)
returns table(membership_id uuid,first_name text,last_name text,is_admin boolean,mfa_ready boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_principal_pastor(p_church) or not public.my_session_is_active() then raise exception 'Accès refusé' using errcode='42501'; end if;
 return query select m.id,p.first_name,p.last_name,
   exists(select 1 from public.member_roles r where r.membership_id=m.id and r.archived_at is null),
   exists(select 1 from auth.mfa_factors f where f.user_id=p.user_id and f.status='verified')
 from public.memberships m join public.persons p on p.id=m.person_id
 where m.church_id=p_church and m.archived_at is null and public.sensitive_grantee_is_ready(m.id)
 order by p.last_name,p.first_name,m.id;
end;
$$;
create function public.sensitive_access_overview(p_church uuid)
returns table(membership_id uuid,first_name text,last_name text,scope text,source text,scope_detail text,
  grant_id uuid,expires_at timestamptz,revoked_at timestamptz,reason text,module_enabled boolean,grantee_active boolean,observed_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_principal_pastor(p_church) or not public.my_session_is_active() then raise exception 'Accès refusé' using errcode='42501'; end if;
 return query
 with role_access as (
  select m.id as mid,p.first_name,p.last_name,
    case when r.role='treasurer' then 'named_donations' else 'pastoral_notes' end as sc,
    case when r.role='treasurer' then 'treasurer' when r.is_lead then 'principal' else 'tribe' end as src,
    t.name as detail
  from public.member_roles r join public.memberships m on m.id=r.membership_id join public.persons p on p.id=m.person_id
  left join public.tribes t on t.id=r.scope_id
  where r.church_id=p_church and r.archived_at is null and m.archived_at is null
    and ((r.role='pastor' and r.is_lead) or r.role='treasurer' or (r.role='tribe_leader' and r.scope_type='tribe' and t.archived_at is null))
 ), author_access as (
  select distinct m.id as mid,p.first_name,p.last_name
  from public.memberships m join public.persons p on p.id=m.person_id
  where m.church_id=p_church and m.archived_at is null
    and exists(select 1 from public.pastoral_notes n join public.memberships target on target.id=n.membership_id
      where n.church_id=p_church and n.author_person_id=p.id and not n.restricted and target.archived_at is null)
    and exists(select 1 from public.member_roles r where r.membership_id=m.id and r.archived_at is null
      and (r.role='pastor' or (r.role='tribe_leader' and exists(select 1 from public.tribes t where t.id=r.scope_id and t.archived_at is null))
        or (r.role='dept_leader' and exists(select 1 from public.departments d where d.id=r.scope_id and d.archived_at is null))))
 ), combined as (
  select r.mid,r.first_name,r.last_name,r.sc,r.src,r.detail,null::uuid as gid,null::timestamptz as expiry,null::timestamptz as revoked,null::text as why from role_access r
  union all select a.mid,a.first_name,a.last_name,'pastoral_notes','author',null,null,null,null,null from author_access a
  union all select m.id,p.first_name,p.last_name,g.scope,'delegation',null,g.id,g.expires_at,g.revoked_at,g.reason
    from public.sensitive_access_grants g join public.memberships m on m.id=g.grantee_membership_id join public.persons p on p.id=m.person_id
    where g.church_id=p_church
 ) select c.mid,c.first_name,c.last_name,c.sc,c.src,c.detail,c.gid,c.expiry,c.revoked,c.why,
    public.has_module(p_church,case c.sc when 'pastoral_notes' then 'pastoral_care' else 'donations' end),
    case when c.src='delegation' then public.sensitive_grantee_is_ready(c.mid) else exists(select 1 from public.memberships member where member.id=c.mid and member.archived_at is null) end,now()
 from combined c order by c.last_name,c.first_name,c.sc,c.src,c.gid;
end;
$$;
revoke all on function public.sensitive_access_candidates(uuid),public.sensitive_access_overview(uuid) from public,anon,authenticated,service_role;
grant execute on function public.sensitive_access_candidates(uuid),public.sensitive_access_overview(uuid) to authenticated;
