-- V03-14 · Les réglages de l'église : lecture par le pasteur et le super admin ; modification par le super admin ou le
-- pasteur principal ; la durée de conservation des notes par le PASTEUR PRINCIPAL seulement, de 1 à 10 ans.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(14);

-- Lire
select tests.authenticate_as('superadmin@test.local');
select results_eq($$ select absence_threshold, dept_join_policy, notes_retention_years from public.church_settings $$,
  $$ values (2, 'all', 5) $$, 'super admin : il lit les réglages de SON église (et seulement elle)');
-- Le super admin change les seuils, pas la durée de conservation
select lives_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 5) $$,
  'super admin : seuil d''absence et politique d''adhésion');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 7) $$,
  '42501', null, 'super admin : la durée de conservation, refusée');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 0, 'all', 5) $$,
  '23514', null, 'un seuil d''absence de 0 : refusé');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 2, 'tous', 5) $$,
  '23514', null, 'une politique d''adhésion inconnue : refusée');
select throws_ok($$ update public.church_settings set absence_threshold = 9 $$,
  '42501', null, 'écriture directe : refusée (la fonction écrit)');
select tests.clear_authentication();

-- Le pasteur principal : la durée de conservation, de 1 à 10
select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 7) $$,
  'pasteur principal : durée de conservation à 7 ans');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 0) $$,
  '23514', null, 'durée de 0 an : refusée');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 11) $$,
  '23514', null, 'durée de 11 ans : refusée');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local', 'aal1');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 8) $$,
  '42501', null, 'pasteur principal en aal1 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('adjoint@test.local');
select throws_ok($$ select public.update_church_settings('0c000000-0000-4000-8000-000000000001', 3, 'members', 9) $$,
  '42501', null, 'pasteur ADJOINT : refusé');
select tests.clear_authentication();

select tests.authenticate_as('tresorier@test.local');
select is_empty($$ select 1 from public.church_settings $$, 'le trésorier ne lit pas les réglages');
select tests.clear_authentication();

-- Ce qui a été enregistré, et journalisé
select results_eq($$ select absence_threshold, dept_join_policy, notes_retention_years from public.church_settings
  where church_id = '0c000000-0000-4000-8000-000000000001' $$,
  $$ values (3, 'members', 7) $$, 'les réglages enregistrés : ceux des personnes autorisées seulement');
select ok(exists (select 1 from public.audit_log where table_name = 'church_settings' and action = 'update'
  and after ->> 'notes_retention_years' = '7'), 'audit_log : le changement de durée est journalisé');

select * from finish();
rollback;
