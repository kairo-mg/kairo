-- V03-06 · Lien personnel ; validation après saisie, avant tout compte Auth.
create table public.member_invitations (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  email text not null check(email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email)<=254),
  token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
  requires_approval boolean not null default false,
  approved_at timestamptz,
  approved_by_person_id uuid,
  membership_id uuid,
  invited_by_person_id uuid not null,
  expires_at timestamptz not null default now()+interval '72 hours',
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check(expires_at > created_at and expires_at <= created_at+interval '72 hours'),
  foreign key(community_id,church_id) references kairo.churches(community_id,id),
  foreign key(community_id,church_id,membership_id) references public.memberships(community_id,church_id,id),
  foreign key(community_id,invited_by_person_id) references public.persons(community_id,id),
  foreign key(community_id,approved_by_person_id) references public.persons(community_id,id)
);
create index member_invitations_community_idx on public.member_invitations(community_id);
create index member_invitations_church_idx on public.member_invitations(church_id);
create index member_invitations_membership_idx on public.member_invitations(membership_id);
create index member_invitations_inviter_idx on public.member_invitations(invited_by_person_id);
create index member_invitations_approver_idx on public.member_invitations(approved_by_person_id);
create unique index member_invitations_pending_idx on public.member_invitations(church_id,email) where used_at is null and revoked_at is null;
alter table public.member_invitations enable row level security;
revoke all on public.member_invitations from anon,authenticated;
grant select on public.member_invitations to authenticated;
create policy member_invitations_select_staff on public.member_invitations for select to authenticated
  using(public.has_role(church_id,array['welcome','pastor','super_admin']::public.app_role[]));
create trigger audit after insert or update or delete on public.member_invitations
  for each row execute function public.audit_trigger('masque');

create function public.create_member_invitation(p_church uuid,p_email text,p_hash text,p_requires_approval boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_community uuid; v_id uuid;
begin
  if not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Invitation refusée' using errcode='42501';
  end if;
  select community_id into strict v_community from kairo.churches where id=p_church and archived_at is null;
  -- Sérialise les renvois pour la même église, y compris si aucune invitation n'existe encore.
  perform 1 from kairo.churches where id=p_church for update;
  update public.member_invitations set revoked_at=now() where church_id=p_church and email=lower(btrim(p_email)) and used_at is null and revoked_at is null;
  insert into public.member_invitations(community_id,church_id,email,token_hash,requires_approval,invited_by_person_id)
    values(v_community,p_church,lower(btrim(p_email)),p_hash,p_requires_approval,public.current_person_id(v_community)) returning id into v_id;
  return v_id;
end;
$$;
create function public.review_member_invitation(p_invitation uuid,p_approve boolean)
returns void language plpgsql security definer set search_path='' as $$
declare v_i public.member_invitations;
begin
  select * into v_i from public.member_invitations where id=p_invitation for update;
  if v_i.id is null or not public.has_role(v_i.church_id,array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Validation refusée' using errcode='42501';
  end if;
  if not p_approve then
    update public.member_invitations set revoked_at=now() where id=p_invitation;
  elsif v_i.used_at is not null and v_i.revoked_at is null then
    update public.member_invitations set approved_at=coalesce(approved_at,now()), approved_by_person_id=public.current_person_id(community_id) where id=p_invitation;
  else
    raise exception 'Saisie attendue avant validation' using errcode='23514';
  end if;
end;
$$;
-- Lecture avant connexion : empreinte + communauté indispensables, réponse minimale.
create function public.member_invitation_entry(p_community uuid,p_hash text)
returns table(slug text,email text) language sql stable security definer set search_path='' as $$
  select c.slug,i.email from public.member_invitations i join kairo.churches c on c.id=i.church_id
  where i.community_id=p_community and i.token_hash=p_hash and i.used_at is null and i.revoked_at is null
    and i.expires_at>now() and c.archived_at is null;
$$;
-- La consommation et la fiche sans compte sont une seule transaction, protégée contre le rejeu.
create function public.submit_member_invitation(p_community uuid,p_hash text,p_first_name text,p_last_name text,p_sex text,p_birth_date date,p_heard_from text,p_status public.membership_status,p_consent_version text,p_children jsonb)
returns table(invitation_id uuid,needs_approval boolean) language plpgsql security definer set search_path='' as $$
declare v_i public.member_invitations; v_membership uuid;
begin
  select * into v_i from public.member_invitations where community_id=p_community and token_hash=p_hash and used_at is null and revoked_at is null and expires_at>now() for update;
  if v_i.id is null then raise exception 'Invitation invalide' using errcode='42501'; end if;
  if p_consent_version is distinct from 'v1' then raise exception 'Consentement invalide' using errcode='23514'; end if;
  v_membership := public.register_newcomer(v_i.church_id,null,p_first_name,p_last_name,p_sex,v_i.email,null,p_birth_date,p_heard_from,p_status,p_consent_version,p_children);
  update public.member_invitations set used_at=now(),membership_id=v_membership,approved_at=case when not requires_approval then now() end where id=v_i.id;
  return query select v_i.id,v_i.requires_approval;
end;
$$;
-- Clé secrète uniquement : ne fournit les données d'activation qu'après validation.
create function public.member_invitation_activation(p_community uuid,p_invitation uuid)
returns table(email text) language sql stable security definer set search_path='' as $$
  select i.email from public.member_invitations i where i.id=p_invitation and i.community_id=p_community
    and i.used_at is not null and i.approved_at is not null and i.revoked_at is null;
$$;
create function public.attach_invited_user(p_community uuid,p_invitation uuid,p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_i public.member_invitations;
begin
  select * into v_i from public.member_invitations where id=p_invitation and community_id=p_community and approved_at is not null and used_at is not null and revoked_at is null for update;
  if v_i.id is null or not exists(select 1 from auth.users where id=p_user and lower(email)=v_i.email) then raise exception 'Activation refusée' using errcode='42501'; end if;
  -- Une identité existante de cette communauté n'est jamais remplacée (anti-doublon, V03-03).
  if v_i.membership_id is not null then
    update public.persons p set user_id=p_user from public.memberships m where m.id=v_i.membership_id and p.id=m.person_id and p.user_id is null
      and not exists(select 1 from public.persons other where other.community_id=p_community and other.user_id=p_user);
  end if;
end;
$$;
revoke all on function public.create_member_invitation(uuid,text,text,boolean), public.review_member_invitation(uuid,boolean), public.member_invitation_entry(uuid,text), public.submit_member_invitation(uuid,text,text,text,text,date,text,public.membership_status,text,jsonb), public.member_invitation_activation(uuid,uuid), public.attach_invited_user(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.create_member_invitation(uuid,text,text,boolean),public.review_member_invitation(uuid,boolean) to authenticated;
grant execute on function public.member_invitation_entry(uuid,text), public.submit_member_invitation(uuid,text,text,text,text,date,text,public.membership_status,text,jsonb), public.member_invitation_activation(uuid,uuid),public.attach_invited_user(uuid,uuid,uuid) to service_role;
