-- V03-10 · Tribus et départements : qui les gère, qui les lit, l'isolation par tribu (in_scope), le périmètre des rôles.
-- seed.sql : « Tribu 1 » (d1…01, responsable tribu@, membre fidele@), « Tribu 2 » (d1…02, membre media@),
-- « Tribu 3 » (d1…03, vide) ; départements df…01 à df…03.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(29);

-- ---------------------------------------------------------------------------
-- 1. Créer, renommer, archiver : le super admin ou le pasteur principal, dans LEUR église
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin@test.local');
select lives_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'tribe', 'Tribu 4') $$,
  'super admin : crée une tribu');
select throws_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'tribe', ' tribu 4 ') $$,
  '23505', null, 'deux tribus actives du même nom (majuscules et espaces ignorés) : refusé');
select lives_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'department', 'Protocole (fictif)') $$,
  'super admin : crée un département');
select throws_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'club', 'X') $$,
  '23514', null, 'un type de groupe inconnu : refusé');
select lives_ok($$ select public.rename_group('tribe', 'd1000000-0000-4000-8000-000000000003', 'Tribu Trois') $$,
  'super admin : renomme une tribu');
select throws_ok($$ select public.archive_group('tribe', 'd1000000-0000-4000-8000-000000000001') $$,
  '23503', null, 'archiver une tribu qui a encore un responsable : refusé (le retirer d''abord)');
select lives_ok($$ select public.archive_group('tribe', 'd1000000-0000-4000-8000-000000000002') $$,
  'archiver une tribu sans responsable : autorisé');
select ok((select archived_at is not null from public.tribes where id = 'd1000000-0000-4000-8000-000000000002'),
  'la tribu archivée est gardée (règle 5), avec sa date d''archivage');
select results_eq($$ select status from public.group_members where group_id = 'd1000000-0000-4000-8000-000000000002' $$,
  array['left'], 'ses membres l''ont quittée : l''historique reste');
select throws_ok($$ select public.rename_group('tribe', 'd1000000-0000-4000-8000-000000000002', 'Revenue') $$,
  'P0002', null, 'une tribu archivée ne se renomme plus');
select lives_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'tribe', 'Tribu 2') $$,
  'le nom d''une tribu archivée peut resservir');
select throws_ok($$ insert into public.tribes (community_id, church_id, name) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Pirate') $$,
  '42501', null, 'écriture directe dans tribes : refusée (les fonctions écrivent)');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'department', 'Intercession (fictif)') $$,
  'pasteur principal : crée un département');
select tests.clear_authentication();

select tests.authenticate_as('adjoint@test.local');
select throws_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'tribe', 'Tribu 5') $$,
  '42501', null, 'pasteur adjoint : ne gère pas les groupes');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select throws_ok($$ select public.archive_group('department', 'df000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'accueil : n''archive rien');
select tests.clear_authentication();

select tests.authenticate_as('superadmin@test.local', 'aal1');
select throws_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'tribe', 'Tribu 6') $$,
  '42501', null, 'super admin en aal1 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('superadmin-test@test.local');
select throws_ok($$ select public.create_group('0c000000-0000-4000-8000-000000000001', 'tribe', 'Tribu 7') $$,
  '42501', null, 'super admin d''une AUTRE communauté : refusé');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Lire les groupes : les membres de l'église, pas les autres
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local', 'aal1');
select ok((select count(*) from public.tribes where archived_at is null) >= 3,
  'un fidèle de l''église lit ses tribus (sans double authentification)');
select results_eq(
  $$ select g.group_id from public.group_members g where g.status = 'active' $$,
  array['d1000000-0000-4000-8000-000000000001'::uuid], 'un fidèle lit SA tribu, pas les adhésions des autres');
select tests.clear_authentication();

select tests.authenticate_as('fidele-test@test.local', 'aal1');
select is_empty($$ select 1 from public.tribes $$, 'un fidèle d''une autre communauté ne lit aucune tribu ici');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. in_scope couvre la tribu : le responsable de « Tribu 1 » voit SA tribu, jamais une autre
-- ---------------------------------------------------------------------------
select tests.authenticate_as('tribu@test.local');
select ok(exists (select 1 from public.persons where email = 'fidele@test.local'),
  'responsable de tribu : il voit la fiche d''un membre de SA tribu');
select ok(not exists (select 1 from public.persons where email = 'media@test.local'),
  'responsable de tribu : PAS la fiche d''un membre d''une autre tribu');
select ok(not exists (select 1 from public.persons where email = 'pasteur@test.local'),
  'responsable de tribu : PAS la fiche d''une personne sans tribu');
select ok(not exists (select 1 from public.persons where email like '%-test@test.local'),
  'responsable de tribu : rien de l''autre église');
select ok(not exists (select 1 from public.group_members where group_id <> 'd1000000-0000-4000-8000-000000000001'),
  'responsable de tribu : les adhésions de SA tribu seulement');
select tests.clear_authentication();

select tests.authenticate_as('tribu@test.local', 'aal1');
select results_eq($$ select email from public.persons $$, array['tribu@test.local'],
  'responsable de tribu en aal1 : sa fiche seulement');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Le périmètre d'un rôle désigne un VRAI groupe de la même église
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000006', 'tribe_leader', 'tribe', 'd1000000-0000-4000-8000-0000000000ff') $$,
  '23503', null, 'responsable d''une tribu qui n''existe pas : refusé');
select lives_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000006', 'tribe_leader', 'tribe', 'd1000000-0000-4000-8000-000000000003') $$,
  'pasteur principal : nomme l''accueil responsable de « Tribu Trois »');
select throws_ok($$ select public.archive_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$,
  '23503', null, 'et cette tribu ne s''archive plus tant qu''elle a ce responsable');
select tests.clear_authentication();

select * from finish();
rollback;
