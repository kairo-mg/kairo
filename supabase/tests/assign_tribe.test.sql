-- V03-12 · Assigner une tribu : l'accueil, le pasteur ou le super admin (aal2) ; une seule tribu active, l'historique
-- reste ; la tribu ouvre la fiche à son responsable. seed.sql : fidele@ (ae…09) dans « Tribu 1 » ; accueil@ (ae…06)
-- sans tribu ; tribu@ responsable de « Tribu 1 ».
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(13);

select tests.authenticate_as('accueil@test.local');
select lives_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-000000000002') $$,
  'l''accueil change la tribu d''un fidèle (Tribu 1 → Tribu 2)');
-- L'accueil peut affecter, mais seul un rôle de lecture complète vérifie l'adhésion stockée.
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local');
select results_eq(
  $$ select group_id from public.group_members where membership_id = 'ae000000-0000-4000-8000-000000000009' and group_type = 'tribe' and status = 'active' $$,
  array['d1000000-0000-4000-8000-000000000002'::uuid], 'une seule tribu active : la nouvelle');
select results_eq(
  $$ select status from public.group_members where membership_id = 'ae000000-0000-4000-8000-000000000009' and group_id = 'd1000000-0000-4000-8000-000000000001' $$,
  array['left'], 'l''ancienne est quittée : l''historique reste');
select tests.clear_authentication();
select tests.authenticate_as('accueil@test.local');
select lives_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-000000000002') $$,
  'la même tribu deux fois : rien ne change');
select throws_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-0000000000ff') $$,
  '23503', null, 'une tribu inconnue : refusée');
select throws_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-00000000000b', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'une personne d''une AUTRE église : refusé');
select tests.clear_authentication();

-- Le responsable de « Tribu 1 » ne voit plus la fiche du fidèle parti en « Tribu 2 »
select tests.authenticate_as('tribu@test.local');
select ok(not exists (select 1 from public.persons where email = 'fidele@test.local'),
  'le responsable de l''ancienne tribu ne voit plus la fiche');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000009', null) $$,
  'le pasteur retire la tribu (aucune tribu)');
select is_empty($$ select 1 from public.group_members where membership_id = 'ae000000-0000-4000-8000-000000000009' and group_type = 'tribe' and status = 'active' $$,
  'plus aucune tribu active');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local', 'aal1');
select throws_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'l''accueil en aal1 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('tribu@test.local');
select throws_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000009', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'un responsable de tribu n''assigne pas (il s''ouvrirait des fiches)');
select tests.clear_authentication();

select tests.authenticate_as('media@test.local');
select throws_ok($$ select public.assign_tribe('ae000000-0000-4000-8000-000000000006', 'd1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'le média n''assigne pas');
select tests.clear_authentication();

select ok(exists (select 1 from public.audit_log where table_name = 'group_members' and action = 'update' and after ->> 'status' = 'left'),
  'audit_log : le changement de tribu est journalisé');

select * from finish();
rollback;
