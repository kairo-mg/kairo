-- V02-17 · Blocage après 5 essais : 5 échecs en 15 minutes bloquent CE compte 15 minutes ; le super admin est prévenu.
-- Sur les données de test (seed.sql). Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(20);

-- Seul le serveur (clé secrète) enregistre les essais
select is(has_function_privilege('anon', 'public.register_login_failure(text, text)', 'execute'), false,
  'non connecté : ne peut pas enregistrer un échec (sinon n''importe qui bloquerait n''importe quel compte)');
select is(has_function_privilege('authenticated', 'public.register_login_failure(text, text)', 'execute'), false,
  'un compte connecté non plus');
select is(has_function_privilege('authenticated', 'public.lockout_notification_recipients(uuid, text)', 'execute'), false,
  'un compte connecté ne voit pas qui serait prévenu');

set local role service_role;

-- ---------------------------------------------------------------------------
-- 1. Le seuil
-- ---------------------------------------------------------------------------
select is((select bool_or(public.register_login_failure('cible@test.local', 'password')) from generate_series(1, 4)), false,
  '4 échecs : le 4e ne bloque pas');
select is(public.login_locked_until('cible@test.local', 'password'), null, '4 échecs : pas de blocage');
select is(public.register_login_failure('Cible@Test.Local ', 'password'), true,
  'le 5e échec (majuscules et espaces ignorées) déclenche le blocage');
select ok(public.login_locked_until('cible@test.local', 'password') between now() + interval '14 minutes' and now() + interval '15 minutes',
  'bloqué pendant 15 minutes');
select is(public.register_login_failure('cible@test.local', 'password'), false,
  'le 6e échec ne « redéclenche » pas (le super admin n''est prévenu qu''une fois)');

-- ---------------------------------------------------------------------------
-- 2. Ce qui n'est pas touché
-- ---------------------------------------------------------------------------
select is(public.login_locked_until('cible@test.local', 'email_code'), null, 'une autre sorte d''essai n''est pas bloquée');
select is(public.login_locked_until('autre@test.local', 'password'), null, 'un autre courriel n''est pas bloqué');
select is((select count(*)::int from public.login_attempts where email_hash = encode(extensions.digest('cible@test.local', 'sha256'), 'hex')), 6,
  'les essais sont enregistrés par l''empreinte du courriel');
reset role;
select is((select count(*)::int from public.login_attempts a where a.email_hash ~ '@'), 0, 'le courriel lui-même n''est jamais enregistré');
set local role service_role;

-- ---------------------------------------------------------------------------
-- 3. Une connexion réussie remet à zéro ; des échecs anciens ou espacés ne bloquent pas ; un blocage finit
-- ---------------------------------------------------------------------------
select public.clear_login_failures('cible@test.local', 'password');
select is(public.login_locked_until('cible@test.local', 'password'), null, 'après une connexion réussie : plus de blocage');

reset role;
insert into public.login_attempts (email_hash, kind, failed_at)
select encode(extensions.digest('espace@test.local', 'sha256'), 'hex'), 'password', now() - (g * interval '5 minutes')
from generate_series(0, 4) g;  -- 5 échecs sur 20 minutes
insert into public.login_attempts (email_hash, kind, failed_at)
select encode(extensions.digest('ancien@test.local', 'sha256'), 'hex'), 'password', now() - interval '31 minutes' - (g * interval '1 minute')
from generate_series(0, 4) g;  -- 5 échecs groupés, il y a plus de 30 minutes
insert into public.login_attempts (email_hash, kind, failed_at)
select encode(extensions.digest('recent@test.local', 'sha256'), 'hex'), 'password', now() - interval '10 minutes' - (g * interval '1 minute')
from generate_series(0, 4) g;  -- 5 échecs groupés, il y a 10 à 14 minutes
set local role service_role;
select is(public.login_locked_until('espace@test.local', 'password'), null, '5 échecs étalés sur 20 minutes : pas de blocage');
select is(public.login_locked_until('ancien@test.local', 'password'), null, 'un blocage de plus de 15 minutes est terminé');
select ok(public.login_locked_until('recent@test.local', 'password') > now(), 'un blocage de moins de 15 minutes court encore');

-- ---------------------------------------------------------------------------
-- 4. Qui prévenir
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select email from public.lockout_notification_recipients('0a000000-0000-4000-8000-000000000001', 'tresorier@test.local') $$,
  array['superadmin@test.local'],
  'le compte d''un trésorier : le super admin de son église est prévenu'
);
select is_empty($$ select * from public.lockout_notification_recipients('0a000000-0000-4000-8000-000000000001', 'fidele@test.local') $$,
  'un fidèle sans rôle : personne (pas d''alerte pour l''espace des fidèles)');
select is_empty($$ select * from public.lockout_notification_recipients('0a000000-0000-4000-8000-000000000001', 'inconnu@test.local') $$,
  'un courriel inconnu : personne (et rien n''est révélé à l''écran)');
select is_empty($$ select * from public.lockout_notification_recipients('0a000000-0000-4000-8000-000000000002', 'tresorier@test.local') $$,
  'une autre communauté : personne (le trésorier n''y a pas de fiche)');
reset role;

select * from finish();
rollback;
