-- V03-11 · Adhésion à un département (cahier 4.3, décision 12) : demande, décision du responsable, départ.
--
--   request_department(département)         : la personne connectée demande à entrer. La politique de l'église
--                                             (church_settings.dept_join_policy) est appliquée ICI, d'après le statut de
--                                             son appartenance : « all » (tous sauf partis ou transférés),
--                                             « assembly_and_members » (assemblée et membres), « members » (membres) ;
--   decide_department_request(demande, oui) : le responsable de CE département (ou le pasteur, ou le super admin)
--                                             accepte ou refuse ; jamais sa propre demande ;
--   leave_department(département)           : la personne quitte (ou retire sa demande).
-- Un fidèle se connecte par code (aal1) : demander et quitter ne demandent pas la double authentification ; décider,
-- oui (has_role l'exige). La lecture des demandes suit les politiques de group_members (V03-10) : un responsable de
-- département ne voit que celles de SON département.
-- in_scope couvre aussi le département : son responsable voit les fiches des personnes ACTIVES ou EN ATTENTE dans SON
-- département (il ne décide pas d'une demande sans savoir qui la fait ; matrice « Voir les fiches : son département »).
-- Règle 12 : une migration fusionnée n'est jamais modifiée (le statut « rejected » est ajouté ici, pas dans « groups »).

alter table public.group_members drop constraint group_members_status_check;
alter table public.group_members add constraint group_members_status_check
  check (status in ('pending', 'active', 'left', 'rejected'));

-- Le statut d'appartenance permet-il de demander, selon la politique de l'église ?
create function public.can_join_department(p_policy text, p_status public.membership_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case p_policy
    when 'all' then p_status not in ('left', 'transferred')
    when 'assembly_and_members' then p_status in ('assembly', 'member')
    when 'members' then p_status = 'member'
    else false
  end;
$$;
revoke all on function public.can_join_department(text, public.membership_status) from public, anon, authenticated, service_role;

create function public.request_department(p_department uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_department public.departments;
  v_membership public.memberships;
  v_policy text;
  v_id uuid;
begin
  select d.* into v_department from public.departments d where d.id = p_department and d.archived_at is null;
  if v_department.id is null then
    raise exception 'Département inconnu ou archivé' using errcode = 'no_data_found';
  end if;
  select m.* into v_membership from public.memberships m
  where m.church_id = v_department.church_id and m.archived_at is null
    and m.person_id = public.current_person_id(v_department.community_id);
  if v_membership.id is null then
    raise exception 'Il faut appartenir à cette église pour demander' using errcode = 'insufficient_privilege';
  end if;

  select s.dept_join_policy into v_policy from public.church_settings s where s.church_id = v_department.church_id;
  if not public.can_join_department(coalesce(v_policy, 'members'), v_membership.status) then
    raise exception 'La politique d''adhésion de l''église ne permet pas encore cette demande'
      using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.group_members g
    where g.membership_id = v_membership.id and g.group_type = 'department' and g.group_id = p_department
      and g.status in ('pending', 'active')
  ) then
    raise exception 'Une demande est déjà en cours, ou la personne est déjà dans ce département'
      using errcode = 'unique_violation';
  end if;

  insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
  values (v_department.community_id, v_department.church_id, v_membership.id, 'department', p_department, 'pending')
  returning id into v_id;
  return v_id;
end;
$$;

create function public.decide_department_request(p_request uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.group_members;
  v_actor uuid;
begin
  select g.* into v_request from public.group_members g
  where g.id = p_request and g.group_type = 'department' and g.status = 'pending'
  for update;
  if v_request.id is null then
    raise exception 'Demande inconnue ou déjà décidée' using errcode = 'no_data_found';
  end if;
  if not (
    public.has_role(v_request.church_id, array['dept_leader']::public.app_role[], v_request.group_id)
    or public.has_role(v_request.church_id, array['super_admin', 'pastor']::public.app_role[])
  ) then
    raise exception 'Seul le responsable de ce département décide' using errcode = 'insufficient_privilege';
  end if;
  v_actor := public.current_person_id(v_request.community_id);
  if exists (select 1 from public.memberships m where m.id = v_request.membership_id and m.person_id = v_actor) then
    raise exception 'On ne décide pas de sa propre demande' using errcode = 'insufficient_privilege';
  end if;

  update public.group_members
  set status = case when p_accept then 'active' else 'rejected' end,
      decided_by_person_id = v_actor,
      decided_at = now()
  where id = v_request.id;
end;
$$;

create function public.leave_department(p_department uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.group_members g
  set status = 'left', decided_at = now(), decided_by_person_id = m.person_id
  from public.memberships m
  where g.membership_id = m.id and g.group_type = 'department' and g.group_id = p_department
    and g.status in ('pending', 'active')
    and m.person_id = public.current_person_id(m.community_id);
  if not found then
    raise exception 'Aucune adhésion ni demande en cours' using errcode = 'no_data_found';
  end if;
end;
$$;

revoke all on function public.request_department(uuid) from public, anon, authenticated, service_role;
revoke all on function public.decide_department_request(uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.leave_department(uuid) from public, anon, authenticated, service_role;
grant execute on function public.request_department(uuid) to authenticated;
grant execute on function public.decide_department_request(uuid, boolean) to authenticated;
grant execute on function public.leave_department(uuid) to authenticated;

-- in_scope (même corps que V03-10, plus le département du responsable)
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
        public.has_role(m.church_id, array['pastor', 'super_admin', 'welcome']::public.app_role[])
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
