-- V02-11 · Double authentification exigée pour TOUS les droits d'administration, dans la base.
--
-- Le trou fermé : un mot de passe volé (session aal1) suffisait à lire les fiches de toute l'église en appelant l'API
-- directement, sans passer par l'écran. Protéger seulement les pages /admin ne protégeait rien (règle 2).
--
-- Comment : has_role et is_principal_pastor répondent NON sans aal2. Toutes les politiques et fonctions qui s'appuient
-- dessus en héritent d'un coup : fiches et appartenances vues par le personnel (in_scope, person_in_scope), rôles,
-- invitations (lecture, création, annulation), journal d'audit. Les droits d'une personne sur SES données (politiques
-- « self », current_person_id) ne changent pas : un fidèle se connecte par code (aal1). admin_church_ids et
-- admin_churches restent en aal1 : la connexion en a besoin AVANT le code de la double authentification.
--
-- Aussi : codes de secours (consume_recovery_code) et plafond des alertes de blocage (une par compte et par heure).
-- Règle 12 : une migration fusionnée n'est jamais modifiée ; ici, « create or replace » des fonctions de V02-03.

-- ---------------------------------------------------------------------------
-- 1. La session a-t-elle passé la double authentification ?
-- ---------------------------------------------------------------------------
create function public.has_aal2()
returns boolean
language sql
stable
set search_path = ''
as $$ select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'; $$;

revoke all on function public.has_aal2() from public, anon, authenticated, service_role;
grant execute on function public.has_aal2() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. has_role et is_principal_pastor exigent aal2 (même corps que V02-03, plus la dernière condition)
-- ---------------------------------------------------------------------------
create or replace function public.has_role(
  p_church uuid,
  p_roles public.app_role[],
  p_scope_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_aal2() and exists (
    select 1
    from public.member_roles r
    join public.memberships m on m.id = r.membership_id
    join public.persons p on p.id = m.person_id
    join kairo.churches c on c.id = r.church_id
    join kairo.communities co on co.id = c.community_id
    where p.user_id = (select auth.uid())
      and r.church_id = p_church
      and r.role = any (p_roles)
      and (r.scope_type = 'church' or (p_scope_id is not null and r.scope_id = p_scope_id))
      and r.archived_at is null
      and m.archived_at is null
      and c.archived_at is null
      and co.status = 'active'
      and co.archived_at is null
  );
$$;

create or replace function public.is_principal_pastor(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_aal2() and exists (
    select 1
    from public.member_roles r
    join public.memberships m on m.id = r.membership_id
    join public.persons p on p.id = m.person_id
    join kairo.churches c on c.id = r.church_id
    join kairo.communities co on co.id = c.community_id
    where p.user_id = (select auth.uid())
      and r.church_id = p_church
      and r.role = 'pastor'
      and r.is_lead
      and r.scope_type = 'church'
      and r.archived_at is null
      and m.archived_at is null
      and c.archived_at is null
      and co.status = 'active'
      and co.archived_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Code de secours (« j'ai perdu mon téléphone ») : le serveur, avec la clé secrète, le CONSOMME (une seule fois).
--    Renvoie vrai si le code était valable (ni utilisé, ni remplacé) ; il est alors daté « utilisé ».
-- ---------------------------------------------------------------------------
create function public.consume_recovery_code(p_user uuid, p_code_hash text)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with utilise as (
    update public.mfa_recovery_codes
    set used_at = now()
    where user_id = p_user and code_hash = p_code_hash and used_at is null and replaced_at is null
    returning 1
  )
  select exists (select 1 from utilise);
$$;

revoke all on function public.consume_recovery_code(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.consume_recovery_code(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Plafond des alertes (remarque de l'équipe sur V02-17) : au plus UNE alerte par compte, par communauté et par
--    heure. Sinon, quelqu'un qui déclenche des blocages en boucle remplirait la boîte du super admin.
--    Mêmes règles que login_attempts : empreinte du courriel seulement, exception à la règle 1, clé secrète seulement.
-- ---------------------------------------------------------------------------
create table public.lockout_alerts (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  sent_at timestamptz not null default now()
);

create index lockout_alerts_lookup_idx on public.lockout_alerts (email_hash, community_id, sent_at desc);
alter table public.lockout_alerts enable row level security;
revoke all on public.lockout_alerts from anon, authenticated;

-- Vrai si une alerte peut partir maintenant (et la note) ; faux si une est déjà partie dans l'heure
create function public.claim_lockout_alert(p_email text, p_community uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(extensions.digest(lower(btrim(p_email)), 'sha256'), 'hex');
begin
  -- Deux blocages simultanés ne passent pas tous les deux : verrou sur ce compte le temps de la transaction
  perform pg_advisory_xact_lock(hashtextextended(v_hash || p_community::text, 0));
  if exists (
    select 1 from public.lockout_alerts
    where email_hash = v_hash and community_id = p_community and sent_at > now() - interval '1 hour'
  ) then
    return false;
  end if;
  insert into public.lockout_alerts (email_hash, community_id) values (v_hash, p_community);
  return true;
end;
$$;

-- Journal d'audit (V02-06) : la table a community_id, donc le déclencheur (garde-fou de audit_log.test.sql)
create trigger audit after insert or update or delete on public.lockout_alerts
  for each row execute function public.audit_trigger();

revoke all on function public.claim_lockout_alert(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.claim_lockout_alert(text, uuid) to service_role;
