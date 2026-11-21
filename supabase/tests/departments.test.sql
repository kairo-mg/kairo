-- V03-11 · Adhésion à un département : la politique de l'église appliquée dans la base, le responsable ne voit et ne
-- décide que pour SON département, la personne quitte. seed.sql : departement@ responsable de « Chantres (fictif) »
-- (df…01) ; fidele@ (ae…09, membre) ; media@ (ae…08).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(25);

-- ---------------------------------------------------------------------------
-- 1. Demander (un fidèle, connecté par code : aal1)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local', 'aal1');
select lives_ok($$ select public.request_department('df000000-0000-4000-8000-000000000001') $$,
  'un membre demande à entrer dans « Chantres » (politique « all »)');
select throws_ok($$ select public.request_department('df000000-0000-4000-8000-000000000001') $$,
  '23505', null, 'deux demandes en cours pour le même département : refusé');
select results_eq($$ select status from public.group_members where group_type = 'department' $$,
  array['pending'], 'il voit SA demande, en attente');
select throws_ok($$ select public.decide_department_request((select id from public.group_members where group_type = 'department'), true) $$,
  '42501', null, 'il ne décide pas de sa propre demande');
select tests.clear_authentication();

select tests.authenticate_as('media@test.local', 'aal1');
select lives_ok($$ select public.request_department('df000000-0000-4000-8000-000000000002') $$,
  'un autre fidèle demande « Communication »');
select tests.clear_authentication();

select tests.authenticate_as('fidele-test@test.local', 'aal1');
select throws_ok($$ select public.request_department('df000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'une personne d''une AUTRE église ne demande pas ici');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. La politique de l'église, d'après le statut de l'appartenance (vérifiée dans la base)
-- ---------------------------------------------------------------------------
update public.church_settings set dept_join_policy = 'members' where church_id = '0c000000-0000-4000-8000-000000000001';
update public.memberships set status = 'assembly' where id = 'ae000000-0000-4000-8000-000000000009';
select tests.authenticate_as('fidele@test.local', 'aal1');
select throws_ok($$ select public.request_department('df000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'politique « membres seulement » : une personne de l''assemblée ne peut pas demander');
select tests.clear_authentication();

update public.church_settings set dept_join_policy = 'assembly_and_members' where church_id = '0c000000-0000-4000-8000-000000000001';
select tests.authenticate_as('fidele@test.local', 'aal1');
select lives_ok($$ select public.request_department('df000000-0000-4000-8000-000000000003') $$,
  'politique « assemblée et membres » : la même personne peut demander');
select tests.clear_authentication();

update public.church_settings set dept_join_policy = 'all' where church_id = '0c000000-0000-4000-8000-000000000001';
update public.memberships set status = 'left' where id = 'ae000000-0000-4000-8000-000000000008';
select tests.authenticate_as('media@test.local', 'aal1');
select throws_ok($$ select public.request_department('df000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'politique « tous » : une personne partie ne demande plus');
select tests.clear_authentication();
update public.memberships set status = 'member' where id in ('ae000000-0000-4000-8000-000000000008', 'ae000000-0000-4000-8000-000000000009');

-- ---------------------------------------------------------------------------
-- 3. Le responsable : SON département seulement, avec aal2
-- ---------------------------------------------------------------------------
-- L'identifiant est lu AVANT (en aal1, le responsable ne voit aucune demande) : c'est bien le DROIT qui est refusé
select set_config('tests.demande', (select id::text from public.group_members
  where group_id = 'df000000-0000-4000-8000-000000000001' and status = 'pending'), true);
select tests.authenticate_as('departement@test.local', 'aal1');
select throws_ok(
  $$ select public.decide_department_request(current_setting('tests.demande')::uuid, true) $$,
  '42501', null, 'responsable de CE département, mais en aal1 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('departement@test.local');
select ok(exists (select 1 from public.persons where email = 'fidele@test.local'),
  'le responsable de « Chantres » voit la fiche de la personne qui demande à y entrer');
select ok(not exists (select 1 from public.persons where email = 'media@test.local'),
  'mais pas celle d''une personne qui demande un AUTRE département');
select ok(not exists (select 1 from public.persons where email = 'tresorier@test.local'),
  'ni celle d''une personne sans lien avec son département');
select results_eq(
  $$ select group_id from public.group_members where group_type = 'department' and status = 'pending' $$,
  array['df000000-0000-4000-8000-000000000001'::uuid],
  'le responsable de « Chantres » voit les demandes de SON département, pas celles de « Communication »');
select throws_ok(
  $$ select public.decide_department_request((select g.id from public.group_members g where g.group_id = 'df000000-0000-4000-8000-000000000002' limit 1), true) $$,
  'P0002', null, 'la demande d''un autre département lui est invisible : introuvable');
select tests.clear_authentication();
-- Et même en connaissant l'identifiant de cette demande : pas le droit
select set_config('tests.autre', (select id::text from public.group_members
  where group_id = 'df000000-0000-4000-8000-000000000002' and status = 'pending'), true);
select tests.authenticate_as('departement@test.local');
select throws_ok($$ select public.decide_department_request(current_setting('tests.autre')::uuid, true) $$,
  '42501', null, 'la demande d''un autre département, identifiant connu : refusé');
select lives_ok(
  $$ select public.decide_department_request((select id from public.group_members where group_id = 'df000000-0000-4000-8000-000000000001' and status = 'pending'), true) $$,
  'il accepte la demande de « Chantres »');
select tests.clear_authentication();

select results_eq(
  $$ select status from public.group_members where group_id = 'df000000-0000-4000-8000-000000000001' and membership_id = 'ae000000-0000-4000-8000-000000000009' $$,
  array['active'], 'la personne est maintenant dans le département');
select ok(exists (select 1 from public.audit_log where table_name = 'group_members' and action = 'update' and after ->> 'status' = 'active'),
  'audit_log : la décision est journalisée');

-- Connaître un UUID ne donne pas le droit de décider ; la lecture est aussi désormais fermée à l'accueil.
select set_config('tests.refused_request',(select id::text from public.group_members where group_id='df000000-0000-4000-8000-000000000002' and status='pending'),true);
select tests.authenticate_as('accueil@test.local');
select throws_ok(
  $$ select public.decide_department_request(current_setting('tests.refused_request')::uuid, true) $$,
  '42501', null, 'l''accueil ne décide pas des adhésions');
select tests.clear_authentication();

-- Le super admin, faute de responsable : il refuse « Communication »
select tests.authenticate_as('superadmin@test.local');
select lives_ok(
  $$ select public.decide_department_request((select id from public.group_members where group_id = 'df000000-0000-4000-8000-000000000002' and status = 'pending'), false) $$,
  'le super admin décide pour un département sans responsable (ici : refus)');
select tests.clear_authentication();
select results_eq($$ select status from public.group_members where group_id = 'df000000-0000-4000-8000-000000000002' $$,
  array['rejected'], 'une demande refusée garde sa trace (« rejected »)');

-- ---------------------------------------------------------------------------
-- 4. Quitter
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local', 'aal1');
select lives_ok($$ select public.leave_department('df000000-0000-4000-8000-000000000001') $$, 'il quitte « Chantres »');
select throws_ok($$ select public.leave_department('df000000-0000-4000-8000-000000000001') $$,
  'P0002', null, 'quitter deux fois : rien à quitter');
select throws_ok($$ insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009', 'department', 'df000000-0000-4000-8000-000000000002', 'active') $$,
  '42501', null, 'écriture directe (s''inscrire « actif » soi-même) : refusée');
select tests.clear_authentication();

select * from finish();
rollback;
