-- V02-10 · Activation d'un compte invité : la personne a un mot de passe et une double authentification vérifiée
-- (aal2) ; ALORS SEULEMENT la base lui donne sa fiche, son appartenance et son rôle, et l'invitation est consommée.
-- Puis elle reçoit 10 codes de secours, montrés une seule fois et stockés hachés.
--
-- Comment lire ce fichier : 1. les codes de secours ; 2. accept_invitation ; 3. store_recovery_codes.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. Les codes de secours (Supabase Auth ne les fournit pas)
--    EXCEPTION À LA RÈGLE 1 (ni community_id ni church_id) : un code de secours appartient au COMPTE, comme le compte
--    lui-même (auth.users), pas à une communauté. Un compte administrateur de deux communautés n'a qu'une double
--    authentification. Pour la même raison, pas de journal d'audit (il exige community_id) ; la table ne garde que
--    des empreintes, et rien ne s'efface : un code utilisé ou remplacé est daté.
--    Personne ne la lit par l'API : RLS activée, aucune politique, aucun droit ; seulement les fonctions ci-dessous.
-- ---------------------------------------------------------------------------
create table public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- L'empreinte SHA-256 du code (en hexadécimal), jamais le code
  code_hash text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  used_at timestamptz,
  -- Une nouvelle série remplace l'ancienne : l'ancienne est datée, pas effacée
  replaced_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, code_hash)
);

create index mfa_recovery_codes_user_id_idx on public.mfa_recovery_codes (user_id);

alter table public.mfa_recovery_codes enable row level security;
revoke all on public.mfa_recovery_codes from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. accept_invitation : la personne connectée, AVEC double authentification, accepte son invitation
--    Vérifie, dans la base : l'invitation est en attente (ni utilisée, ni révoquée, ni expirée) ; la session est aal2 ;
--    le courriel du compte est celui de l'invitation. Puis, en une seule transaction : sa fiche dans la communauté (la
--    sienne si elle existe, sinon une nouvelle), son appartenance à l'église (la sienne si elle existe), son rôle,
--    et l'invitation devient utilisée. Le rôle de l'invitation n'est jamais sensible (contrainte de V02-09).
--    Renvoie l'église.
-- ---------------------------------------------------------------------------
create function public.accept_invitation(p_token_hash text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_email text;
  v_invitation public.invitations;
  v_person uuid;
  v_membership uuid;
begin
  if v_user is null or coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then
    raise exception 'Activation : la double authentification doit être vérifiée' using errcode = 'insufficient_privilege';
  end if;

  -- « for update » : deux activations en même temps du même lien ne peuvent pas réussir toutes les deux
  select i.* into v_invitation
  from public.invitations i
  join kairo.churches c on c.id = i.church_id
  join kairo.communities co on co.id = i.community_id
  where i.token_hash = p_token_hash
    and i.used_at is null and i.revoked_at is null and i.expires_at > now()
    and c.archived_at is null and co.status = 'active' and co.archived_at is null
  for update of i;
  if v_invitation.id is null then
    raise exception 'Invitation inconnue, utilisée ou expirée' using errcode = 'no_data_found';
  end if;

  select lower(u.email) into v_email from auth.users u where u.id = v_user;
  if v_email is distinct from v_invitation.email then
    raise exception 'Cette invitation est destinée à un autre courriel' using errcode = 'insufficient_privilege';
  end if;

  -- La fiche de la personne dans la communauté
  select p.id into v_person from public.persons p
  where p.community_id = v_invitation.community_id and p.user_id = v_user;
  if v_person is null then
    insert into public.persons (community_id, user_id, first_name, last_name, email)
    values (v_invitation.community_id, v_user, v_invitation.first_name, v_invitation.last_name, v_invitation.email)
    returning id into v_person;
  end if;

  -- Son appartenance à l'église (son église d'origine si elle n'en a pas encore)
  select m.id into v_membership from public.memberships m
  where m.person_id = v_person and m.church_id = v_invitation.church_id and m.archived_at is null;
  if v_membership is null then
    insert into public.memberships (community_id, church_id, person_id, status, is_home_church)
    values (
      v_invitation.community_id, v_invitation.church_id, v_person, 'member',
      not exists (select 1 from public.memberships m where m.person_id = v_person and m.is_home_church and m.archived_at is null)
    )
    returning id into v_membership;
  end if;

  -- Son rôle (s'il ne l'a pas déjà, sur toute l'église)
  if not exists (
    select 1 from public.member_roles r
    where r.membership_id = v_membership and r.role = v_invitation.role
      and r.scope_type = v_invitation.scope_type and r.scope_id is not distinct from v_invitation.scope_id
      and r.archived_at is null
  ) then
    insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id)
    values (v_invitation.community_id, v_invitation.church_id, v_membership, v_invitation.role,
            v_invitation.scope_type, v_invitation.scope_id);
  end if;

  update public.invitations set used_at = now() where id = v_invitation.id;
  return v_invitation.church_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. store_recovery_codes : enregistrer les 10 codes de secours de la personne connectée (aal2), par leurs empreintes
--    Les codes sont créés et montrés par le serveur, une seule fois. Une nouvelle série remplace l'ancienne.
-- ---------------------------------------------------------------------------
create function public.store_recovery_codes(p_code_hashes text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null or coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then
    raise exception 'Codes de secours : la double authentification doit être vérifiée' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(array_length(p_code_hashes, 1), 0) <> 10
     or (select count(distinct h) from unnest(p_code_hashes) h) <> 10
     or exists (select 1 from unnest(p_code_hashes) h where h !~ '^[0-9a-f]{64}$') then
    raise exception 'Codes de secours : exactement 10 empreintes SHA-256 différentes' using errcode = 'invalid_parameter_value';
  end if;

  update public.mfa_recovery_codes
  set replaced_at = now()
  where user_id = v_user and used_at is null and replaced_at is null;

  insert into public.mfa_recovery_codes (user_id, code_hash)
  select v_user, h from unnest(p_code_hashes) h;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. auth_user_id_by_email : le compte d'un courriel, pour l'étape du mot de passe (clé secrète SEULEMENT)
--    Une personne invitée peut déjà avoir un compte (une fidèle qui devient responsable). Le serveur, avec la clé
--    secrète, lui donne alors un mot de passe au lieu de créer un second compte. Le schéma auth n'est pas exposé par
--    l'API : cette fonction est la seule porte, et seul service_role l'ouvre. Ce n'est PAS une prise de contrôle :
--    seul celui qui a reçu l'invitation dans CETTE boîte de courriel a le jeton.
-- ---------------------------------------------------------------------------
create function public.auth_user_id_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
$$;

revoke all on function public.auth_user_id_by_email(text) from public, anon, authenticated, service_role;
grant execute on function public.auth_user_id_by_email(text) to service_role;

revoke all on function public.accept_invitation(text) from public, anon, authenticated, service_role;
revoke all on function public.store_recovery_codes(text[]) from public, anon, authenticated, service_role;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.store_recovery_codes(text[]) to authenticated;
