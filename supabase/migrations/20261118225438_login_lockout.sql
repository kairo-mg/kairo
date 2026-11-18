-- V02-17 · Blocage après 5 essais (planche, écran login-admin) : 5 échecs en 15 minutes bloquent la connexion de CE
-- compte pendant 15 minutes, et le super admin est prévenu.
--
-- Pourquoi par COMPTE : Supabase Auth limite les essais par adresse IP ; quelqu'un qui change d'adresse IP pouvait
-- essayer sans fin sur le même compte.
--
-- Règles :
--   - On ne garde que l'EMPREINTE du courriel (SHA-256 du courriel en minuscules), jamais le courriel.
--   - Un courriel inconnu se bloque comme un vrai : le blocage ne révèle pas si un compte existe.
--   - Seul le SERVEUR (clé secrète) enregistre un essai ou lève un blocage : sinon, n'importe qui pourrait bloquer
--     n'importe quel compte en appelant l'API directement.
--   - Une connexion réussie remet le compteur à zéro (les essais sont datés « effacés », rien ne s'efface).
--   - Sortes d'essais : 'password' (administration), 'email_code' (code par courriel des fidèles), 'totp' (V02-11).
--   - EXCEPTION À LA RÈGLE 1 (ni community_id ni church_id) : un compte vit dans la cellule (décision 24), pas dans une
--     communauté ; comme mfa_recovery_codes. Pas de journal d'audit (il exige community_id).
--   - Conservation : des empreintes et des dates seulement ; le nettoyage des lignes de plus de 30 jours viendra avec
--     les tâches planifiées (pg_cron).
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

create table public.login_attempts (
  id uuid primary key default gen_random_uuid(),
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  kind text not null check (kind in ('password', 'email_code', 'totp')),
  failed_at timestamptz not null default now(),
  -- Daté à la connexion réussie : l'essai ne compte plus
  cleared_at timestamptz
);

create index login_attempts_lookup_idx on public.login_attempts (email_hash, kind, failed_at desc);

alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

-- Le seuil et les durées, écrits une seule fois
create function public.login_lockout_rule()
returns table (max_failures int, window_duration interval, lock_duration interval)
language sql
immutable
set search_path = ''
as $$ select 5, interval '15 minutes', interval '15 minutes'; $$;

-- Jusqu'à quand ce courriel est bloqué pour cette sorte d'essai (null : pas bloqué)
create function public.login_locked_until(p_email text, p_kind text)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  with regle as (select * from public.login_lockout_rule()),
  recents as (
    select a.failed_at
    from public.login_attempts a, regle
    where a.email_hash = encode(extensions.digest(lower(btrim(p_email)), 'sha256'), 'hex')
      and a.kind = p_kind
      and a.cleared_at is null
      and a.failed_at > now() - regle.window_duration - regle.lock_duration
  ),
  fenetre as (
    -- Le blocage dure à partir du 5e échec ; on regarde chaque échec et les 4 précédents dans la fenêtre
    select r.failed_at as cinquieme
    from recents r, regle
    where (select count(*) from recents r2
           where r2.failed_at <= r.failed_at and r2.failed_at > r.failed_at - regle.window_duration) >= regle.max_failures
  )
  select max(f.cinquieme) + (select lock_duration from regle)
  from fenetre f
  having max(f.cinquieme) + (select lock_duration from regle) > now();
$$;

-- Enregistrer un échec ; renvoie vrai si CET échec vient de déclencher le blocage (pour prévenir le super admin une
-- seule fois)
create function public.register_login_failure(p_email text, p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_avant timestamptz := public.login_locked_until(p_email, p_kind);
begin
  insert into public.login_attempts (email_hash, kind)
  values (encode(extensions.digest(lower(btrim(p_email)), 'sha256'), 'hex'), p_kind);
  return v_avant is null and public.login_locked_until(p_email, p_kind) is not null;
end;
$$;

-- Une connexion réussie remet le compteur à zéro
create function public.clear_login_failures(p_email text, p_kind text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.login_attempts
  set cleared_at = now()
  where email_hash = encode(extensions.digest(lower(btrim(p_email)), 'sha256'), 'hex')
    and kind = p_kind
    and cleared_at is null;
$$;

-- Qui prévenir : les super admins des églises de CETTE communauté où ce compte a un rôle d'administration.
-- Courriel inconnu, compte sans rôle (fidèle) : personne (et rien n'est révélé : la réponse à l'écran est la même).
create function public.lockout_notification_recipients(p_community uuid, p_email text)
returns table (email text, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct sa.email, sa.first_name
  from auth.users u
  join public.persons cible on cible.user_id = u.id and cible.community_id = p_community
  join public.memberships mc on mc.person_id = cible.id and mc.archived_at is null
  join public.member_roles rc on rc.membership_id = mc.id and rc.role <> 'member' and rc.archived_at is null
  join public.member_roles rs on rs.church_id = rc.church_id and rs.role = 'super_admin' and rs.archived_at is null
  join public.memberships ms on ms.id = rs.membership_id and ms.archived_at is null
  join public.persons sa on sa.id = ms.person_id
  where lower(u.email) = lower(btrim(p_email))
    and sa.email is not null
    and sa.id <> cible.id;
$$;

-- La clé secrète (le serveur) seulement : jamais l'API publique
revoke all on function public.login_lockout_rule() from public, anon, authenticated, service_role;
revoke all on function public.login_locked_until(text, text) from public, anon, authenticated, service_role;
revoke all on function public.register_login_failure(text, text) from public, anon, authenticated, service_role;
revoke all on function public.clear_login_failures(text, text) from public, anon, authenticated, service_role;
revoke all on function public.lockout_notification_recipients(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.login_lockout_rule() to service_role;
grant execute on function public.login_locked_until(text, text) to service_role;
grant execute on function public.register_login_failure(text, text) to service_role;
grant execute on function public.clear_login_failures(text, text) to service_role;
grant execute on function public.lockout_notification_recipients(uuid, text) to service_role;
