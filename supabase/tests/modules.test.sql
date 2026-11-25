-- V03-13 · Les modules : la liste connue, l'état par église, l'activation par le super admin seulement, la dépendance de
-- la série de présences, et rien d'accessible en direct (schéma kairo fermé).
-- seed.sql : Vases d'honneur, tout actif sauf « birthdays » (« streak » actif depuis le lot 25) ; Église test, aucun module.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(16);

select is(public.module_keys(),
  array['presences', 'pastoral_care', 'donations', 'live', 'announcements', 'agenda', 'birthdays', 'streak'],
  'la liste des modules (la même que packages/core/src/modules.ts)');
select is(public.has_module('0c000000-0000-4000-8000-000000000001', 'donations'), true, 'Saint-Hyacinthe : dons actifs');
select is(public.has_module('0c000000-0000-4000-8000-000000000001', 'birthdays'), false, 'Saint-Hyacinthe : anniversaires inactifs');
select is(public.has_module('0c000000-0000-4000-8000-000000000002', 'donations'), false, 'Église test : aucun module');

-- Lire l'état : les membres de l'église
select tests.authenticate_as('fidele@test.local', 'aal1');
select is((select count(*)::int from public.church_modules('0c000000-0000-4000-8000-000000000001')), 8,
  'un fidèle lit l''état des 8 modules de son église');
select throws_ok($$ select * from kairo.community_modules $$, '42501', null, 'le schéma kairo reste fermé');
select tests.clear_authentication();

select tests.authenticate_as('fidele-test@test.local', 'aal1');
select is_empty($$ select * from public.church_modules('0c000000-0000-4000-8000-000000000001') $$,
  'une personne d''une autre église ne lit rien');
select tests.clear_authentication();

-- Activer, désactiver : le super admin de l'église
select tests.authenticate_as('superadmin@test.local');
select lives_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'birthdays', true) $$,
  'super admin : active les anniversaires');
select is(public.has_module('0c000000-0000-4000-8000-000000000001', 'birthdays'), true, 'ils sont actifs');
select throws_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'boutique', true) $$,
  '23514', null, 'un module inconnu : refusé');
select lives_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'streak', true) $$,
  'la série de présences, présences actives : autorisé');
select throws_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'presences', false) $$,
  '23514', null, 'désactiver les présences tant que la série est active : refusé');
select tests.clear_authentication();

select ok(exists (select 1 from public.audit_log where table_name = 'community_modules'),
  'audit_log : les changements de modules sont journalisés');

select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'donations', false) $$,
  '42501', null, 'le pasteur principal n''active ni ne désactive (le super admin seulement)');
select tests.clear_authentication();

select tests.authenticate_as('superadmin@test.local', 'aal1');
select throws_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'donations', false) $$,
  '42501', null, 'super admin en aal1 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('superadmin-test@test.local');
select throws_ok($$ select public.set_church_module('0c000000-0000-4000-8000-000000000001', 'donations', false) $$,
  '42501', null, 'super admin d''une AUTRE communauté : refusé');
select tests.clear_authentication();

select * from finish();
rollback;
