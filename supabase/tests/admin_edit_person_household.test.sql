-- Lot H1 · La fiche et le foyer modifiables par l'administration. Autorisé : l'accueil (nom et coordonnées), le pasteur
-- et le super admin (aussi le sexe et la date de naissance), de cette église, session active. Refusé : les autres rôles,
-- une autre communauté, sans session, anon ; le courriel d'un compte ; un courriel déjà pris ; une fiche archivée ; le
-- responsable retiré de son foyer. Tout est journalisé et annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(39);

create temporary table eh_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on eh_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from eh_sessions;
create function tests.eh_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.eh_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table eh_lu (nom text primary key, valeur jsonb);
grant select, insert on eh_lu to authenticated;
create temporary table eh_foyer (nom text primary key, id uuid);
grant select, insert on eh_foyer to authenticated;

-- Saint-Hyacinthe : fidele@ (ae…09, un compte, responsable du foyer a7…01) et son enfant (ae000002…01, sans compte)
-- ---------------------------------------------------------------------------
-- 1. Lire pour modifier
-- ---------------------------------------------------------------------------
select tests.eh_login('pasteur@test.local');
insert into eh_lu values ('pasteur', public.admin_person_household('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000009'));
select is((select valeur->'person'->>'has_account' from eh_lu where nom = 'pasteur'), 'true', 'pasteur : la fiche dit « a un compte »');
select is((select jsonb_array_length(valeur->'households'->0->'members') from eh_lu where nom = 'pasteur'), 2,
  '... son foyer et ses deux membres');
select ok((select jsonb_array_length(valeur->'candidates') > 0 from eh_lu where nom = 'pasteur'),
  '... et les personnes qu''on peut y ajouter');
select is((select valeur->>'can_edit_private' from eh_lu where nom = 'pasteur'), 'true', '... sexe et naissance modifiables');

select tests.eh_login('accueil@test.local');
insert into eh_lu values ('accueil', public.admin_person_household('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001'));
select is((select valeur->'person'->'birth_date' from eh_lu where nom = 'accueil'), 'null'::jsonb,
  'accueil : la date de naissance ne lui est pas montrée');
select is((select valeur->>'can_edit_private' from eh_lu where nom = 'accueil'), 'false', '... ni modifiable');

select tests.eh_login('media@test.local');
select throws_ok($$ select public.admin_person_household('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000009') $$, '42501', null, 'média : lecture refusée');

-- ---------------------------------------------------------------------------
-- 2. Corriger la fiche
-- ---------------------------------------------------------------------------
select tests.eh_login('accueil@test.local');
select lives_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', '  Enfantine ', 'Test', '450 555-0100', 'enfant-fictif@test.local') $$,
  'accueil : corrige le nom, le téléphone et le courriel d''une fiche sans compte');
reset role;
select is((select first_name || '|' || phone || '|' || email from public.persons where id = 'ad000002-0000-4000-8000-000000000001'),
  'Enfantine|450 555-0100|enfant-fictif@test.local', '... enregistré, espaces retirés');
select ok(exists(select 1 from public.audit_log where table_name = 'persons'
  and row_id = 'ad000002-0000-4000-8000-000000000001' and action = 'update'), '... et journalisé');
select is((select birth_date from public.persons where id = 'ad000002-0000-4000-8000-000000000001'),
  (current_date - interval '7 years')::date, '... sans toucher à la date de naissance');

select tests.eh_login('accueil@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'Enfant', 'Test', null, null, true, 'female', '2019-05-01') $$, '42501', null,
  'accueil : le sexe et la date de naissance lui sont refusés');

select tests.eh_login('pasteur@test.local');
select lives_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'Enfant', 'Test', null, null, true, 'female', '2019-05-01') $$,
  'pasteur : corrige aussi le sexe et la date de naissance');
reset role;
select is((select sex || '|' || birth_date::text || '|' || coalesce(phone, '∅') from public.persons
  where id = 'ad000002-0000-4000-8000-000000000001'), 'female|2019-05-01|∅', '... enregistré (téléphone vidé)');

select tests.eh_login('pasteur@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'Enfant', 'Test', null, null, true, null, current_date + 1) $$, '23514', null,
  'une date de naissance dans le futur : refusée');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', '   ', 'Test', null, null) $$, '23514', null, 'un prénom vide : refusé');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000009', 'Fidèle', 'Test', null, 'autre-adresse@test.local') $$, '23503', null,
  'le courriel d''une personne qui a un compte : refusé (elle le change elle-même)');
select lives_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000009', 'Fidèle', 'Test', '450 555-0199', (select email from public.persons
  where id = 'ad000000-0000-4000-8000-000000000009')) $$, '... son téléphone, oui, en gardant son courriel');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'Enfant', 'Test', null, 'PASTEUR@test.local') $$, '23505', null,
  'un courriel déjà celui d''une autre personne : refusé');

-- Refusé : sans rôle, autre rôle, autre communauté, session révoquée, fiche archivée, anon
select tests.eh_login('fidele@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'X', 'Y', null, null) $$, '42501', null, 'un fidèle sans rôle : refusé');
select tests.eh_login('tresorier@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'X', 'Y', null, null) $$, '42501', null, 'le trésorier : refusé');
select tests.eh_login('superadmin-test@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'X', 'Y', null, null) $$, '42501', null, 'une autre communauté : refusé');
reset role;
update public.memberships set archived_at = now() where id = 'ae000000-0000-4000-8000-000000000001';
select tests.eh_login('pasteur@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000001', 'X', 'Y', null, null) $$, '42501', null, 'une fiche archivée : refusé');

-- ---------------------------------------------------------------------------
-- 3. Les foyers
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.admin_create_household('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000009') $$, '23505', null, 'déjà responsable d''un foyer : refusé');
select throws_ok($$ select public.admin_create_household('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001') $$, '23514', null, 'un enfant responsable d''un foyer : refusé');
insert into eh_foyer values ('adjoint', public.admin_create_household('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000003'));
select ok((select id is not null from eh_foyer where nom = 'adjoint'), 'pasteur : crée le foyer d''un adulte');
select throws_ok($$ select public.admin_add_household_child('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000003', 'ae000002-0000-4000-8000-000000000001', false) $$, '23514', null,
  'ajouter un enfant sans l''accord du parent : refusé');
select lives_ok($$ select public.admin_add_household_child('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000003', 'ae000002-0000-4000-8000-000000000001', true) $$,
  'avec l''accord constaté : l''enfant est ajouté (un enfant peut avoir deux foyers)');
select throws_ok($$ select public.admin_add_household_child('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000003', 'ae000002-0000-4000-8000-000000000001', true) $$, '23505', null,
  '... pas deux fois dans le même');
reset role;
select ok((select parental_consent_at is not null from public.household_members
  where household_id = (select id from eh_foyer where nom = 'adjoint') and relation = 'child'), '... date de l''accord gardée');
insert into eh_foyer select 'ligne-enfant', id from public.household_members
  where household_id = (select id from eh_foyer where nom = 'adjoint') and relation = 'child';
insert into eh_foyer select 'ligne-responsable', id from public.household_members
  where household_id = (select id from eh_foyer where nom = 'adjoint') and relation = 'responsible';

select tests.eh_login('media@test.local');
select throws_ok($$ select public.admin_remove_household_member('0c000000-0000-4000-8000-000000000001',
  (select id from eh_foyer where nom = 'ligne-enfant')) $$, '42501', null, 'média : retirer un enfant, refusé');
select tests.eh_login('accueil@test.local');
select throws_ok($$ select public.admin_remove_household_member('0c000000-0000-4000-8000-000000000001',
  (select id from eh_foyer where nom = 'ligne-responsable')) $$, '23503', null, 'retirer le responsable : refusé');
select lives_ok($$ select public.admin_remove_household_member('0c000000-0000-4000-8000-000000000001',
  (select id from eh_foyer where nom = 'ligne-enfant')) $$, 'accueil : retire l''enfant (la ligne est archivée)');
select lives_ok($$ select public.admin_archive_household('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000003') $$, '... et dissout le foyer');
reset role;
select is((select count(*)::int from public.household_members
  where household_id = (select id from eh_foyer where nom = 'adjoint') and archived_at is null), 0,
  '... foyer et lignes archivés, rien d''effacé');

-- Session révoquée, anon, droits
delete from auth.sessions where id = (select session_id from eh_sessions where email = 'pasteur@test.local');
select tests.eh_login('pasteur@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae000002-0000-4000-8000-000000000001', 'X', 'Y', null, null) $$, '42501', null, 'session révoquée : refusé');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.admin_create_household('0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000003') $$, '42501', null, 'anon : refusé');
reset role;
select is(has_function_privilege('authenticated', 'public.admin_household_person(uuid, uuid)', 'execute'), false,
  'la vérification commune n''est pas appelable seule');
select is((select count(*)::int from pg_proc where proname in ('admin_person_household', 'admin_update_person',
  'admin_household_person', 'admin_create_household', 'admin_add_household_child', 'admin_remove_household_member',
  'admin_archive_household') and pronamespace = 'public'::regnamespace and proconfig = array['search_path=""']), 7,
  'search_path vide partout');

select * from finish();
rollback;
