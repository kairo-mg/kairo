-- V02-11 · Double authentification exigée DANS LA BASE pour tous les droits d'administration.
-- Pour chaque rôle, la MÊME requête : elle voit avec aal2 (mot de passe ET code), et ne voit RIEN avec aal1 (un mot de
-- passe volé, utilisé directement contre l'API). Le fidèle, lui, garde sa propre fiche en aal1 (connexion par code).
-- Aussi : codes de secours consommés une fois, plafond des alertes. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(25);

-- ---------------------------------------------------------------------------
-- 1. Le personnel : tout en aal2, rien en aal1
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local', 'aal2');
select ok((select count(*) from public.persons where id::text like 'ad000000-%') = 9, 'pasteur, aal2 : les 9 fiches de son église');
select ok((select count(*) from public.member_roles where id::text like 'af000000-%') = 7, 'pasteur, aal2 : les 7 rôles de son église');
select is(public.is_principal_pastor('0c000000-0000-4000-8000-000000000001'), true, 'pasteur, aal2 : pasteur principal');
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local', 'aal1');
select results_eq($$ select email from public.persons $$, array['pasteur@test.local'], 'pasteur, aal1 (mot de passe seulement) : SA fiche seulement');
select is_empty($$ select 1 from public.member_roles where membership_id <> 'ae000000-0000-4000-8000-000000000002' $$, 'pasteur, aal1 : aucun autre rôle');
select is(public.is_principal_pastor('0c000000-0000-4000-8000-000000000001'), false, 'pasteur, aal1 : pas pasteur principal (rien de sensible ne s''ouvre)');
select is(public.has_role('0c000000-0000-4000-8000-000000000001', array['pastor']::public.app_role[]), false, 'pasteur, aal1 : has_role répond non');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local', 'aal1');
select results_eq($$ select email from public.persons $$, array['accueil@test.local'], 'accueil, aal1 : sa fiche seulement, pas celles de l''église');
select tests.clear_authentication();
select tests.authenticate_as('accueil@test.local', 'aal2');
select ok((select count(*) from public.welcome_directory('0c000000-0000-4000-8000-000000000001') where person_id::text like 'ad000000-%') = 9, 'accueil, aal2 : noms et contacts par projection dédiée');
select tests.clear_authentication();

-- Super admin : invitations et journal
select tests.authenticate_as('superadmin@test.local', 'aal1');
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'welcome', encode(sha256('aal1'), 'hex')) $$,
  '42501', null, 'super admin, aal1 : n''invite pas');
select is_empty($$ select 1 from public.audit_log $$, 'super admin, aal1 : ne lit pas le journal d''audit');
select is_empty($$ select 1 from public.invitations $$, 'super admin, aal1 : ne lit pas les invitations');
select tests.clear_authentication();
select tests.authenticate_as('superadmin@test.local', 'aal2');
select lives_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'welcome', encode(sha256('aal2'), 'hex')) $$,
  'super admin, aal2 : invite');
select ok((select count(*) > 0 from public.audit_log), 'super admin, aal2 : lit le journal d''audit');
select tests.clear_authentication();

-- Sans aal du tout (jeton sans la revendication) : comme aal1
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"ab000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(public.has_aal2(), false, 'un jeton sans « aal » n''est pas aal2');
select results_eq($$ select email from public.persons $$, array['pasteur@test.local'], 'jeton sans « aal » : la fiche de la personne seulement');
reset role;
select set_config('request.jwt.claims', '', true);

-- ---------------------------------------------------------------------------
-- 2. Le fidèle (connexion par code, aal1) : ses propres données, comme avant
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local', 'aal1');
select results_eq($$ select coalesce(email, first_name) from public.persons order by email nulls last $$, array['fidele@test.local', 'Enfant'], 'fidèle, aal1 : sa fiche et celle de son enfant (V03-05)');
select results_eq($$ select person_id from public.memberships order by person_id $$, array['ad000000-0000-4000-8000-000000000009'::uuid, 'ad000002-0000-4000-8000-000000000001'::uuid], 'fidèle, aal1 : son appartenance et celle de son enfant (V03-05)');
select tests.clear_authentication();

-- admin_church_ids reste en aal1 : la connexion en a besoin AVANT le code de la double authentification
select tests.authenticate_as('tresorier@test.local', 'aal1');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$,
  array['0c000000-0000-4000-8000-000000000001'::uuid], 'admin_church_ids fonctionne en aal1 (étape 1 de la connexion)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Codes de secours : consommés une seule fois, par la clé secrète seulement
-- ---------------------------------------------------------------------------
insert into public.mfa_recovery_codes (user_id, code_hash) values
  ('ab000000-0000-4000-8000-000000000002', encode(sha256('CODE1'), 'hex')),
  ('ab000000-0000-4000-8000-000000000002', encode(sha256('CODE2'), 'hex'));
update public.mfa_recovery_codes set replaced_at = now() where code_hash = encode(sha256('CODE2'), 'hex');
select is(has_function_privilege('authenticated', 'public.consume_recovery_code(uuid, text)', 'execute'), false,
  'un compte connecté ne consomme pas un code lui-même (le serveur le fait)');
set local role service_role;
select is(public.consume_recovery_code('ab000000-0000-4000-8000-000000000002', encode(sha256('CODE1'), 'hex')), true, 'un code valable est accepté');
select is(public.consume_recovery_code('ab000000-0000-4000-8000-000000000002', encode(sha256('CODE1'), 'hex')), false, 'le même code une deuxième fois : refusé');
select is(public.consume_recovery_code('ab000000-0000-4000-8000-000000000002', encode(sha256('CODE2'), 'hex')), false, 'un code d''une série remplacée : refusé');
select is(public.consume_recovery_code('ab000000-0000-4000-8000-000000000003', encode(sha256('CODE1'), 'hex')), false, 'le code d''un AUTRE compte : refusé');

-- ---------------------------------------------------------------------------
-- 4. Plafond des alertes : une par compte, par communauté et par heure
-- ---------------------------------------------------------------------------
select is(
  public.claim_lockout_alert('tresorier@test.local', '0a000000-0000-4000-8000-000000000001') and
  not public.claim_lockout_alert('Tresorier@Test.Local', '0a000000-0000-4000-8000-000000000001'),
  true,
  'la première alerte part ; la deuxième dans l''heure, non (majuscules ignorées)'
);
reset role;

select * from finish();
rollback;
