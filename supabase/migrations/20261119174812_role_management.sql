-- V02-14 · Rôles : attribution, retrait, propositions, pasteur principal (décision 21).
--
-- Le risque à éviter : « le super admin n'a pas accès aux notes ni aux dons nominatifs » ne vaut que s'il ne peut ni se
-- donner un rôle sensible, ni en donner un à un second compte (il inviterait un compte, le nommerait responsable de
-- tribu et lirait les notes de cette tribu).
--
-- Les règles, toutes vérifiées ICI (jamais seulement dans l'écran) :
--   - rôles SENSIBLES : pastor, treasurer, tribe_leader (et le drapeau is_lead). Seul le pasteur principal les attribue
--     ou les retire. Le super admin peut seulement les PROPOSER ; seule la confirmation du pasteur principal écrit le rôle ;
--   - autres rôles (super_admin, dept_leader, media, welcome) : le super admin ou le pasteur principal ;
--   - personne ne se donne, ne se retire ni ne se propose un rôle (sinon le pasteur principal se nommerait trésorier et
--     lirait les dons nominatifs, que la décision 21 lui ferme) ;
--   - is_lead ne s'obtient JAMAIS par une attribution : désignation du premier pasteur principal (clé secrète, à
--     l'ouverture de l'église) puis transfert par le pasteur principal en place, seulement ;
--   - tout exige aal2 (has_role et is_principal_pastor le vérifient, V02-11).
-- Aucune écriture directe : authenticated n'a aucun droit d'écriture sur member_roles ni sur role_proposals (défense en
-- profondeur, plus forte qu'une politique « with check » : même une politique trop large ajoutée par erreur ne suffirait
-- pas). Chaque changement est journalisé par les déclencheurs d'audit ; l'application avertit le pasteur principal et la
-- personne (courriel), grâce à role_change_recipients.
--
-- Comment lire ce fichier : 1. propositions ; 2. règles communes ; 3. attribuer, retirer ; 4. proposer, décider ;
-- 5. pasteur principal ; 6. destinataires des avis ; 7. droits.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. Les propositions du super admin (rôles sensibles seulement)
-- ---------------------------------------------------------------------------
create table public.role_proposals (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  membership_id uuid not null,
  role public.app_role not null check (role in ('pastor', 'treasurer', 'tribe_leader')),
  scope_type text not null default 'church' check (scope_type in ('church', 'tribe', 'department')),
  scope_id uuid,
  proposed_by_person_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'rejected')),
  decided_by_person_id uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check ((scope_type = 'church') = (scope_id is null)),
  check ((status = 'pending') = (decided_at is null and decided_by_person_id is null)),
  foreign key (community_id, church_id, membership_id)
    references public.memberships (community_id, church_id, id) on delete restrict,
  foreign key (community_id, proposed_by_person_id) references public.persons (community_id, id) on delete restrict,
  foreign key (community_id, decided_by_person_id) references public.persons (community_id, id) on delete restrict
);

-- Une seule proposition en attente pour le même rôle de la même personne
create unique index role_proposals_one_pending_idx
  on public.role_proposals (membership_id, role, scope_type, scope_id) nulls not distinct
  where status = 'pending';
create index role_proposals_community_id_idx on public.role_proposals (community_id);
create index role_proposals_church_id_idx on public.role_proposals (church_id);

alter table public.role_proposals enable row level security;

-- Lecture : le super admin et le pasteur principal de l'église (aal2, par has_role et is_principal_pastor)
create policy role_proposals_select_church_admins on public.role_proposals
  for select to authenticated
  using (
    public.has_role(church_id, array['super_admin']::public.app_role[])
    or public.is_principal_pastor(church_id)
  );

-- Règle 1 : le GRANT explicite ; aucune écriture directe (les fonctions écrivent)
grant select on public.role_proposals to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.role_proposals from authenticated;
revoke all on public.role_proposals from anon;

create trigger audit after insert or update or delete on public.role_proposals
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 2. Règles communes (fonctions internes : aucun rôle de l'API ne les appelle directement)
-- ---------------------------------------------------------------------------
create function public.is_sensitive_role(p_role public.app_role)
returns boolean
language sql
immutable
set search_path = ''
as $$ select p_role in ('pastor', 'treasurer', 'tribe_leader'); $$;

-- Le périmètre d'un rôle : toute l'église, sauf responsable de tribu (une tribu) et de département (un département).
-- Les tribus et départements arrivent en 0.3.0 : leur clé étrangère aussi.
create function public.check_role_scope(p_role public.app_role, p_scope_type text, p_scope_id uuid)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_role = 'member' then
    raise exception 'Le rôle « member » ne s''attribue pas : c''est l''appartenance elle-même' using errcode = 'check_violation';
  end if;
  if p_role = 'tribe_leader' and (p_scope_type is distinct from 'tribe' or p_scope_id is null) then
    raise exception 'Un responsable de tribu a une tribu' using errcode = 'check_violation';
  end if;
  if p_role = 'dept_leader' and (p_scope_type is distinct from 'department' or p_scope_id is null) then
    raise exception 'Un responsable de département a un département' using errcode = 'check_violation';
  end if;
  if p_role not in ('tribe_leader', 'dept_leader') and (p_scope_type is distinct from 'church' or p_scope_id is not null) then
    raise exception 'Ce rôle vaut pour toute l''église' using errcode = 'check_violation';
  end if;
end;
$$;

-- Qui peut attribuer ou retirer ce rôle dans cette église : le pasteur principal pour un rôle sensible ; le super admin
-- ou le pasteur principal pour les autres. Lève une exception sinon.
create function public.authorize_role_change(p_church uuid, p_role public.app_role)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.is_sensitive_role(p_role) then
    if not public.is_principal_pastor(p_church) then
      raise exception 'Seul le pasteur principal attribue ou retire ce rôle' using errcode = 'insufficient_privilege';
    end if;
  elsif not (public.has_role(p_church, array['super_admin']::public.app_role[]) or public.is_principal_pastor(p_church)) then
    raise exception 'Seuls le super admin et le pasteur principal attribuent ce rôle' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- L'appartenance active visée, avec sa personne
create function public.active_membership(p_membership uuid)
returns public.memberships
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
begin
  select m.* into v_membership from public.memberships m
  join kairo.churches c on c.id = m.church_id
  join kairo.communities co on co.id = m.community_id
  where m.id = p_membership and m.archived_at is null
    and c.archived_at is null and co.status = 'active' and co.archived_at is null;
  if v_membership.id is null then
    raise exception 'Appartenance inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  return v_membership;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Attribuer, retirer
-- ---------------------------------------------------------------------------
create function public.grant_role(
  p_membership uuid,
  p_role public.app_role,
  p_scope_type text default 'church',
  p_scope_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships := public.active_membership(p_membership);
  v_id uuid;
begin
  perform public.authorize_role_change(v_membership.church_id, p_role);
  if public.current_person_id(v_membership.community_id) = v_membership.person_id then
    raise exception 'On ne se donne pas un rôle soi-même' using errcode = 'insufficient_privilege';
  end if;
  perform public.check_role_scope(p_role, p_scope_type, p_scope_id);

  -- is_lead : jamais par une attribution (désignation ou transfert seulement)
  insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
  values (v_membership.community_id, v_membership.church_id, v_membership.id, p_role, p_scope_type, p_scope_id, false)
  returning id into v_id;

  -- Une proposition en attente pour ce même rôle est désormais confirmée (par celui qui vient de l'attribuer)
  update public.role_proposals
  set status = 'confirmed', decided_by_person_id = public.current_person_id(v_membership.community_id), decided_at = now()
  where membership_id = v_membership.id and role = p_role and scope_type = p_scope_type
    and scope_id is not distinct from p_scope_id and status = 'pending';
  return v_id;
end;
$$;

create function public.revoke_role(p_role_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.member_roles;
  v_person uuid;
begin
  select r.* into v_role from public.member_roles r where r.id = p_role_id and r.archived_at is null for update;
  if v_role.id is null then
    raise exception 'Rôle inconnu ou déjà retiré' using errcode = 'no_data_found';
  end if;
  perform public.authorize_role_change(v_role.church_id, v_role.role);
  select m.person_id into v_person from public.memberships m where m.id = v_role.membership_id;
  if public.current_person_id(v_role.community_id) = v_person then
    raise exception 'On ne se retire pas un rôle soi-même' using errcode = 'insufficient_privilege';
  end if;
  if v_role.is_lead then
    raise exception 'Le pasteur principal se remplace par un transfert, pas par un retrait' using errcode = 'insufficient_privilege';
  end if;
  -- Règle 5 : archivé, jamais effacé
  update public.member_roles set archived_at = now() where id = v_role.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Proposer (super admin), décider (pasteur principal)
-- ---------------------------------------------------------------------------
create function public.propose_role(
  p_membership uuid,
  p_role public.app_role,
  p_scope_type text default 'church',
  p_scope_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships := public.active_membership(p_membership);
  v_actor uuid;
  v_id uuid;
begin
  if not public.has_role(v_membership.church_id, array['super_admin']::public.app_role[]) then
    raise exception 'Seul le super admin propose un rôle' using errcode = 'insufficient_privilege';
  end if;
  if not public.is_sensitive_role(p_role) then
    raise exception 'Ce rôle s''attribue directement, sans proposition' using errcode = 'check_violation';
  end if;
  v_actor := public.current_person_id(v_membership.community_id);
  if v_actor = v_membership.person_id then
    raise exception 'On ne se propose pas soi-même' using errcode = 'insufficient_privilege';
  end if;
  perform public.check_role_scope(p_role, p_scope_type, p_scope_id);
  if exists (
    select 1 from public.member_roles r
    where r.membership_id = v_membership.id and r.role = p_role and r.scope_type = p_scope_type
      and r.scope_id is not distinct from p_scope_id and r.archived_at is null
  ) then
    raise exception 'Cette personne a déjà ce rôle' using errcode = 'unique_violation';
  end if;

  insert into public.role_proposals (
    community_id, church_id, membership_id, role, scope_type, scope_id, proposed_by_person_id
  ) values (
    v_membership.community_id, v_membership.church_id, v_membership.id, p_role, p_scope_type, p_scope_id, v_actor
  ) returning id into v_id;
  return v_id;
end;
$$;

-- Confirmer (le rôle est écrit) ou refuser une proposition en attente. Renvoie le rôle créé, ou null si refusée.
create function public.decide_role_proposal(p_proposal uuid, p_confirm boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proposal public.role_proposals;
  v_actor uuid;
  v_role uuid;
begin
  select p.* into v_proposal from public.role_proposals p where p.id = p_proposal and p.status = 'pending' for update;
  if v_proposal.id is null then
    raise exception 'Proposition inconnue ou déjà décidée' using errcode = 'no_data_found';
  end if;
  if not public.is_principal_pastor(v_proposal.church_id) then
    raise exception 'Seul le pasteur principal décide d''une proposition' using errcode = 'insufficient_privilege';
  end if;
  v_actor := public.current_person_id(v_proposal.community_id);

  if p_confirm then
    -- Mêmes règles qu'une attribution directe (personne active, pas soi-même) : grant_role confirme la proposition
    v_role := public.grant_role(v_proposal.membership_id, v_proposal.role, v_proposal.scope_type, v_proposal.scope_id);
  else
    update public.role_proposals
    set status = 'rejected', decided_by_person_id = v_actor, decided_at = now()
    where id = v_proposal.id;
  end if;
  return v_role;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Le pasteur principal : désigné une fois à l'ouverture, ensuite seulement transféré
-- ---------------------------------------------------------------------------
-- Appelée par le script d'ouverture (pnpm admin:invite-first, clé secrète), plus tard par la console (décision 20).
-- Refusée s'il y a déjà un pasteur principal. Journalisée par le déclencheur d'audit de member_roles.
create function public.designate_first_principal_pastor(p_church uuid, p_person uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church kairo.churches;
  v_membership uuid;
  v_role uuid;
begin
  select c.* into v_church from kairo.churches c where c.id = p_church and c.archived_at is null;
  if v_church.id is null then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  if exists (select 1 from public.member_roles r where r.church_id = p_church and r.is_lead and r.archived_at is null) then
    raise exception 'Cette église a déjà un pasteur principal : il le transfère lui-même' using errcode = 'unique_violation';
  end if;
  if not exists (select 1 from public.persons p where p.id = p_person and p.community_id = v_church.community_id) then
    raise exception 'Personne inconnue dans cette communauté' using errcode = 'no_data_found';
  end if;

  -- Son appartenance à l'église (son église d'origine si elle n'en a pas encore)
  select m.id into v_membership from public.memberships m
  where m.person_id = p_person and m.church_id = p_church and m.archived_at is null;
  if v_membership is null then
    insert into public.memberships (community_id, church_id, person_id, status, is_home_church)
    values (v_church.community_id, p_church, p_person, 'member',
            not exists (select 1 from public.memberships m where m.person_id = p_person and m.is_home_church and m.archived_at is null))
    returning id into v_membership;
  end if;

  select r.id into v_role from public.member_roles r
  where r.membership_id = v_membership and r.role = 'pastor' and r.scope_type = 'church' and r.archived_at is null;
  if v_role is null then
    insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, is_lead)
    values (v_church.community_id, p_church, v_membership, 'pastor', 'church', true)
    returning id into v_role;
  else
    update public.member_roles set is_lead = true where id = v_role;
  end if;
  return v_role;
end;
$$;

-- Le pasteur principal en place passe la main à un autre membre de l'église, d'un seul coup (atomique) : il reste
-- pasteur, sans is_lead. L'index unique partiel garantit qu'il n'y en a jamais deux.
create function public.transfer_principal_pastor(p_membership uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships := public.active_membership(p_membership);
  v_current public.member_roles;
  v_role uuid;
begin
  if not public.is_principal_pastor(v_membership.church_id) then
    raise exception 'Seul le pasteur principal en place transfère son rôle' using errcode = 'insufficient_privilege';
  end if;
  if public.current_person_id(v_membership.community_id) = v_membership.person_id then
    raise exception 'Le transfert va à une autre personne' using errcode = 'check_violation';
  end if;

  select r.* into v_current from public.member_roles r
  where r.church_id = v_membership.church_id and r.is_lead and r.archived_at is null
  for update;
  update public.member_roles set is_lead = false where id = v_current.id;

  select r.id into v_role from public.member_roles r
  where r.membership_id = v_membership.id and r.role = 'pastor' and r.scope_type = 'church' and r.archived_at is null;
  if v_role is null then
    insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, is_lead)
    values (v_membership.community_id, v_membership.church_id, v_membership.id, 'pastor', 'church', true)
    returning id into v_role;
  else
    update public.member_roles set is_lead = true where id = v_role;
  end if;
  return v_role;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. À qui envoyer l'avis d'un changement : le pasteur principal de l'église et la personne concernée.
--    Pour le super admin et le pasteur de cette église seulement (ils voient déjà ces fiches par la RLS).
-- ---------------------------------------------------------------------------
create function public.role_change_recipients(p_church uuid, p_person uuid)
returns table (kind text, email text, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'principal', p.email, p.first_name
  from public.member_roles r
  join public.memberships m on m.id = r.membership_id
  join public.persons p on p.id = m.person_id
  where public.has_role(p_church, array['super_admin', 'pastor']::public.app_role[])
    and r.church_id = p_church and r.is_lead and r.archived_at is null and p.email is not null
  union all
  select 'person', p.email, p.first_name
  from public.persons p
  where public.has_role(p_church, array['super_admin', 'pastor']::public.app_role[])
    and p.id = p_person and p.email is not null
    and exists (select 1 from public.memberships m where m.person_id = p.id and m.church_id = p_church);
$$;

-- ---------------------------------------------------------------------------
-- 7. Droits : les fonctions internes ne sont appelées par personne ; la désignation, par la clé secrète seulement.
-- ---------------------------------------------------------------------------
revoke all on function public.is_sensitive_role(public.app_role) from public, anon, authenticated, service_role;
revoke all on function public.check_role_scope(public.app_role, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.authorize_role_change(uuid, public.app_role) from public, anon, authenticated, service_role;
revoke all on function public.active_membership(uuid) from public, anon, authenticated, service_role;

revoke all on function public.grant_role(uuid, public.app_role, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.revoke_role(uuid) from public, anon, authenticated, service_role;
revoke all on function public.propose_role(uuid, public.app_role, text, uuid) from public, anon, authenticated, service_role;
revoke all on function public.decide_role_proposal(uuid, boolean) from public, anon, authenticated, service_role;
revoke all on function public.transfer_principal_pastor(uuid) from public, anon, authenticated, service_role;
revoke all on function public.role_change_recipients(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.designate_first_principal_pastor(uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function public.grant_role(uuid, public.app_role, text, uuid) to authenticated;
grant execute on function public.revoke_role(uuid) to authenticated;
grant execute on function public.propose_role(uuid, public.app_role, text, uuid) to authenticated;
grant execute on function public.decide_role_proposal(uuid, boolean) to authenticated;
grant execute on function public.transfer_principal_pastor(uuid) to authenticated;
grant execute on function public.role_change_recipients(uuid, uuid) to authenticated;
grant execute on function public.designate_first_principal_pastor(uuid, uuid) to service_role;
