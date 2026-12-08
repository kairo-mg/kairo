-- V02-09 · Invitations des responsables : un lien personnel, à usage unique, valable 72 heures (cahier 6.6).
--
-- Qui invite qui (décision 19) : Kaïro invite le PREMIER super admin d'une église (script pnpm admin:invite-first,
-- clé secrète, create_first_invitation) ; ensuite, c'est le super admin de l'église qui invite (create_invitation).
-- Une invitation ne donne JAMAIS de rôle sensible (décision 21) : pastor, treasurer et tribe_leader ne s'obtiennent
-- que par la confirmation du pasteur principal (V02-14). La base le refuse, l'écran ne fait que le refléter.
--
-- Le jeton : 32 octets aléatoires créés par le serveur, envoyés dans le lien du courriel, JAMAIS stockés. La base ne
-- garde que son empreinte SHA-256 (token_hash). Retrouver une invitation = connaître le jeton.
-- L'activation (V02-10) consommera l'invitation (used_at) ; invitation_by_token refuse déjà une invitation utilisée,
-- expirée ou révoquée.
--
-- Comment lire ce fichier : 1. la table ; 2. la lecture (super admin de l'église) ; 3. les fonctions qui écrivent ;
-- 4. la fonction qui lit une invitation par son jeton ; 5. le journal d'audit.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. La table
-- ---------------------------------------------------------------------------
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  email text not null
    check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  first_name text not null check (length(btrim(first_name)) between 1 and 100),
  last_name text not null check (length(btrim(last_name)) between 1 and 100),
  -- Décision 21 : jamais un rôle sensible par invitation
  role public.app_role not null check (role not in ('pastor', 'treasurer', 'tribe_leader')),
  scope_type text not null default 'church' check (scope_type in ('church', 'tribe', 'department')),
  scope_id uuid,
  -- L'empreinte SHA-256 du jeton, en hexadécimal ; jamais le jeton lui-même
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  -- Règle 5 : une invitation annulée est révoquée, pas effacée
  revoked_at timestamptz,
  -- Nul pour la première invitation d'une église (Kaïro)
  invited_by_person_id uuid,
  created_at timestamptz not null default now(),
  check ((scope_type = 'church') = (scope_id is null)),
  -- 72 heures au plus (cahier 6.6)
  check (expires_at > created_at and expires_at <= created_at + interval '72 hours'),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, invited_by_person_id) references public.persons (community_id, id) on delete restrict
);

-- Une seule invitation en attente par courriel et par église (une nouvelle révoque l'ancienne)
create unique index invitations_one_pending_idx
  on public.invitations (church_id, email) where used_at is null and revoked_at is null;
create index invitations_community_id_idx on public.invitations (community_id);
create index invitations_church_id_idx on public.invitations (church_id);

-- ---------------------------------------------------------------------------
-- 2. Lecture : le super admin de l'église. Aucune écriture directe par l'API (fonctions ci-dessous).
-- ---------------------------------------------------------------------------
alter table public.invitations enable row level security;

revoke all on public.invitations from anon;
revoke insert, update, delete on public.invitations from authenticated;

create policy invitations_select_super_admin on public.invitations
  for select to authenticated
  using (public.has_role(church_id, array['super_admin']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- 3. Écrire : inviter, annuler, inviter le premier super admin
-- ---------------------------------------------------------------------------

-- Le super admin invite un responsable (rôle non sensible, sur toute l'église ; les tribus et départements arrivent
-- en 0.3.0). Une invitation déjà en attente pour ce courriel dans cette église est révoquée : une seule reste valable.
create function public.create_invitation(
  p_church uuid,
  p_email text,
  p_first_name text,
  p_last_name text,
  p_role public.app_role,
  p_token_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_email text := lower(btrim(p_email));
  v_id uuid;
begin
  -- Les droits, AU DÉBUT (guide SECURITE-RLS, règle 5)
  if not public.has_role(p_church, array['super_admin']::public.app_role[]) then
    raise exception 'Seul le super admin de cette église peut inviter' using errcode = 'insufficient_privilege';
  end if;
  if p_role in ('pastor', 'treasurer', 'tribe_leader') then
    raise exception 'Une invitation ne donne jamais de rôle sensible (décision 21)' using errcode = 'insufficient_privilege';
  end if;

  select c.community_id into v_community from kairo.churches c where c.id = p_church;

  update public.invitations
  set revoked_at = now()
  where church_id = p_church and email = v_email and used_at is null and revoked_at is null;

  insert into public.invitations (
    community_id, church_id, email, first_name, last_name, role, token_hash, expires_at, invited_by_person_id
  ) values (
    v_community, p_church, v_email, btrim(p_first_name), btrim(p_last_name), p_role, p_token_hash,
    now() + interval '72 hours', public.current_person_id(v_community)
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Le super admin annule une invitation en attente de son église
create function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.invitations where id = p_invitation;
  if v_church is null or not public.has_role(v_church, array['super_admin']::public.app_role[]) then
    raise exception 'Seul le super admin de cette église peut annuler cette invitation' using errcode = 'insufficient_privilege';
  end if;
  update public.invitations
  set revoked_at = now()
  where id = p_invitation and used_at is null and revoked_at is null;
end;
$$;

-- Kaïro invite le PREMIER super admin d'une église (script pnpm admin:invite-first, avec la clé secrète). Refusé si
-- l'église a déjà un super admin actif : ensuite, c'est lui qui invite.
create function public.create_first_invitation(
  p_church uuid,
  p_email text,
  p_first_name text,
  p_last_name text,
  p_token_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_email text := lower(btrim(p_email));
  v_id uuid;
begin
  select c.community_id into v_community from kairo.churches c where c.id = p_church and c.archived_at is null;
  if v_community is null then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  if exists (
    select 1 from public.member_roles r
    join public.memberships m on m.id = r.membership_id
    where r.church_id = p_church and r.role = 'super_admin' and r.archived_at is null and m.archived_at is null
  ) then
    raise exception 'Cette église a déjà un super admin : c''est lui qui invite' using errcode = 'unique_violation';
  end if;

  update public.invitations
  set revoked_at = now()
  where church_id = p_church and email = v_email and used_at is null and revoked_at is null;

  insert into public.invitations (
    community_id, church_id, email, first_name, last_name, role, token_hash, expires_at, invited_by_person_id
  ) values (
    v_community, p_church, v_email, btrim(p_first_name), btrim(p_last_name), 'super_admin', p_token_hash,
    now() + interval '72 hours', null
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Lire une invitation par son jeton (page d'activation, V02-10, AVANT toute connexion)
--    Seulement si elle est en attente : ni utilisée, ni révoquée, ni expirée, et son église et sa communauté actives.
--    Ne renvoie que ce dont l'activation a besoin. Connaître l'empreinte revient à connaître le jeton : 32 octets
--    aléatoires, impossibles à deviner.
-- ---------------------------------------------------------------------------
create function public.invitation_by_token(p_token_hash text)
returns table (
  id uuid,
  community_id uuid,
  church_id uuid,
  email text,
  first_name text,
  last_name text,
  role public.app_role,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.community_id, i.church_id, i.email, i.first_name, i.last_name, i.role, i.expires_at
  from public.invitations i
  join kairo.churches c on c.id = i.church_id
  join kairo.communities co on co.id = i.community_id
  where i.token_hash = p_token_hash
    and i.used_at is null
    and i.revoked_at is null
    and i.expires_at > now()
    and c.archived_at is null
    and co.status = 'active'
    and co.archived_at is null;
$$;

-- Droits
revoke all on function public.create_invitation(uuid, text, text, text, public.app_role, text) from public, anon, authenticated, service_role;
revoke all on function public.revoke_invitation(uuid) from public, anon, authenticated, service_role;
revoke all on function public.create_first_invitation(uuid, text, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.invitation_by_token(text) from public, anon, authenticated, service_role;

grant execute on function public.create_invitation(uuid, text, text, text, public.app_role, text) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
-- Le premier super admin : la clé secrète seulement (script de Kaïro), jamais un compte de l'application
grant execute on function public.create_first_invitation(uuid, text, text, text, text) to service_role;
grant execute on function public.invitation_by_token(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4 bis. Les églises que j'administre, avec ce dont l'écran a besoin (V02-09 ; servira au choix de l'église, V02-13)
--    Le schéma kairo reste fermé à l'API : cette fonction ne rend que les églises où la personne connectée a un rôle
--    d'administration (mêmes règles que admin_church_ids), avec leur nom, leur FUSEAU (règle 7 : les dates s'affichent
--    dans le fuseau de l'église, jamais celui du serveur) et si elle y est super admin.
-- ---------------------------------------------------------------------------
create function public.admin_churches(p_community uuid)
returns table (id uuid, name text, timezone text, is_super_admin boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, c.timezone, bool_or(r.role = 'super_admin')
  from public.member_roles r
  join public.memberships m on m.id = r.membership_id
  join public.persons p on p.id = m.person_id
  join kairo.churches c on c.id = r.church_id
  join kairo.communities co on co.id = c.community_id
  where p.user_id = (select auth.uid())
    and r.community_id = p_community
    and r.role <> 'member'
    and r.archived_at is null
    and m.archived_at is null
    and c.archived_at is null
    and co.status = 'active'
    and co.archived_at is null
  group by c.id, c.name, c.timezone
  order by c.name;
$$;

revoke all on function public.admin_churches(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_churches(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Journal d'audit (V02-06)
-- ---------------------------------------------------------------------------
create trigger audit after insert or update or delete on public.invitations
  for each row execute function public.audit_trigger();
