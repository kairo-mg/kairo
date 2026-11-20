-- V03-01 · Le slug de l'église, pour l'adresse du QR : le personnel qui affiche le QR, personne d'autre.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(6);

select is(has_function_privilege('anon', 'public.church_entry_slug(uuid)', 'execute'), false, 'anon : jamais');

select tests.authenticate_as('accueil@test.local');
select is(public.church_entry_slug('0c000000-0000-4000-8000-000000000001'), 'saint-hyacinthe', 'l''accueil : le slug de son église');
select throws_ok($$ select public.church_entry_slug('0c000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'l''accueil : pas celui d''une autre église');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local', 'aal1');
select throws_ok($$ select public.church_entry_slug('0c000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'aal1 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('tresorier@test.local');
select throws_ok($$ select public.church_entry_slug('0c000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'le trésorier : refusé');
select tests.clear_authentication();

select tests.authenticate_as('fidele@test.local', 'aal1');
select throws_ok($$ select public.church_entry_slug('0c000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'un fidèle : refusé');
select tests.clear_authentication();

select * from finish();
rollback;
