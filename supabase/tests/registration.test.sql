-- V03-02, V03-03, V03-04 · L'inscription : par la clé secrète seulement, avec la version du consentement, statut
-- nouveau venu ou visiteur, jamais un enfant de moins de 14 ans seul.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(15);

select is(has_function_privilege('anon', 'public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text, jsonb)', 'execute'),
  false, 'anon ne crée pas de fiche');
select is(has_function_privilege('authenticated', 'public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text, jsonb)', 'execute'),
  false, 'un compte connecté non plus (le serveur le fait, après le QR)');
select is(has_function_privilege('anon', 'public.church_id_by_slug(uuid, text)', 'execute'), false,
  'anon ne cherche pas une église par son adresse (décision 19)');

set local role service_role;
select is(public.church_id_by_slug('0a000000-0000-4000-8000-000000000001', 'saint-hyacinthe'),
  '0c000000-0000-4000-8000-000000000001'::uuid, 'l''église du QR, par son slug');
select is(public.church_id_by_slug('0a000000-0000-4000-8000-000000000002', 'saint-hyacinthe'), null,
  'le slug d''une église d''une AUTRE communauté : rien');

select lives_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Nouveau', 'Venu', 'male',
  'Nouveau.Venu@Test.Local', null, '1990-05-01', 'friend', 'newcomer', 'v1') $$, 'un nouveau venu, avec son consentement');
reset role;
select results_eq(
  $$ select p.email, m.status::text, m.consent_version, m.heard_from, m.is_home_church
     from public.persons p join public.memberships m on m.person_id = p.id where p.email = 'nouveau.venu@test.local' $$,
  $$ values ('nouveau.venu@test.local', 'newcomer', 'v1', 'friend', true) $$,
  'fiche et appartenance : courriel en minuscules, version du consentement, comment il a connu l''église');
select ok((select consent_at is not null from public.memberships m join public.persons p on p.id = m.person_id
  where p.email = 'nouveau.venu@test.local'), 'la date du consentement est enregistrée');

set local role service_role;
select lives_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'De', 'Passage', 'female',
  null, '450 555-0100', null, null, 'visitor', 'v1') $$, 'un visiteur sans courriel (téléphone seulement)');
select is(public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Autre', 'Personne', 'female',
  ' FIDELE@test.local ', null, null, null, 'newcomer', 'v1'), null, 'un courriel déjà sur une fiche : rien n''est écrit');
select throws_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Sans', 'Consentement', 'male',
  'sans@test.local', null, null, null, 'newcomer', ' ') $$, '23514', null, 'pas de fiche sans consentement');
select throws_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Petit', 'Enfant', 'male',
  'enfant@test.local', null, (current_date - interval '10 years')::date, null, 'newcomer', 'v1') $$,
  '23514', null, 'un enfant de moins de 14 ans ne s''inscrit pas seul');
select throws_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Membre', 'Direct', 'male',
  'membre@test.local', null, null, null, 'member', 'v1') $$, '23514', null, 'une inscription ne donne jamais le statut de membre');
reset role;

select is((select count(*)::int from public.persons where email = 'fidele@test.local'), 1, 'pas de doublon de fiche');
select ok(exists (select 1 from public.audit_log where table_name = 'persons' and action = 'insert'),
  'audit_log : l''inscription est journalisée');

select * from finish();
rollback;
