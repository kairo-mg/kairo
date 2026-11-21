-- V03-05 · Foyers et enfants : qui lit un foyer et la fiche d'un enfant, aucune écriture directe, et l'inscription d'un
-- parent avec ses enfants (consentement parental, âge d'autonomie, tout ou rien).
-- seed.sql : foyer a7…01 de fidele@ (ad…09), enfant « Enfant Test » (ad000002…01, 7 ans, appartenance ae000002…01).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(26);

-- ---------------------------------------------------------------------------
-- 1. Lecture : le parent ; l'accueil, le pasteur, le super admin de l'église ; personne d'autre
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local', 'aal1');
select is((select count(*)::int from public.households), 1, 'le parent voit son foyer');
select is((select count(*)::int from public.household_members), 2, 'le parent voit les membres de son foyer');
select is((select first_name from public.persons where id = 'ad000002-0000-4000-8000-000000000001'), 'Enfant',
  'le parent lit la fiche de son enfant (sans compte)');
select is((select status::text from public.memberships where id = 'ae000002-0000-4000-8000-000000000001'), 'child',
  'le parent lit l''appartenance de son enfant');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select is((select count(*)::int from public.households where id = 'a7000000-0000-4000-8000-000000000001'), 0,
  'l''accueil ne lit pas les lignes complètes des foyers');
select is((select count(*)::int from public.household_members where household_id = 'a7000000-0000-4000-8000-000000000001'), 0,
  'l''accueil passe par la projection du pointage pour les noms du foyer');
select is((select count(*)::int from public.persons where id = 'ad000002-0000-4000-8000-000000000001'), 0,
  'l''accueil ne lit pas la fiche complète de l''enfant');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select is((select count(*)::int from public.households), 1, 'le pasteur voit les foyers de son église');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local', 'aal1');
select is((select count(*)::int from public.households), 0, 'l''accueil sans double authentification : rien');
select tests.clear_authentication();

select tests.authenticate_as('media@test.local');
select is((select count(*)::int from public.households), 0, 'le média ne voit pas les foyers');
select is((select count(*)::int from public.persons where id = 'ad000002-0000-4000-8000-000000000001'), 0,
  'le média ne voit pas la fiche de l''enfant');
select tests.clear_authentication();

select tests.authenticate_as('tribu@test.local');
select is((select count(*)::int from public.persons where id = 'ad000002-0000-4000-8000-000000000001'), 0,
  'le responsable de tribu ne voit pas un enfant hors de sa tribu');
select tests.clear_authentication();

select tests.authenticate_as('connexion@test.local', 'aal1');
select is((select count(*)::int from public.households), 0, 'un autre fidèle ne voit pas le foyer');
select is((select count(*)::int from public.persons where id = 'ad000002-0000-4000-8000-000000000001'), 0,
  'un autre fidèle ne voit pas l''enfant');
select tests.clear_authentication();

select tests.authenticate_as('superadmin-test@test.local');
select is((select count(*)::int from public.households), 0, 'le super admin d''une AUTRE communauté : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Aucune écriture directe, même par le parent ou le pasteur
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local', 'aal1');
select throws_ok($$ insert into public.household_members (community_id, church_id, household_id, person_id, relation)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
          'a7000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000001', 'responsible') $$,
  '42501', null, 'le parent n''ajoute personne directement à son foyer');
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ update public.households set archived_at = now() $$, '42501', null,
  'le pasteur ne modifie pas un foyer directement');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. L'inscription d'un parent avec ses enfants (clé secrète seulement)
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated',
  'public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text, jsonb)', 'execute'),
  false, 'un compte connecté n''inscrit pas une famille');

set local role service_role;
select lives_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Parent', 'Famille', 'female',
  'parent.famille@test.local', null, null, 'friend', 'newcomer', 'v1',
  jsonb_build_array(
    jsonb_build_object('first_name', ' Noah ', 'birth_date', (current_date - interval '6 years')::date),
    jsonb_build_object('first_name', 'Léa', 'birth_date', (current_date - interval '4 years')::date))) $$,
  'un parent et deux enfants');
reset role;
select results_eq(
  $$ select p.first_name, p.last_name, m.status::text, m.consent_version, (m.consent_by_person_id = parent.id),
            p.user_id is null, hm.parental_consent_at is not null
     from public.persons parent
     join public.household_members hm on hm.household_id = (select id from public.households h where h.responsible_person_id = parent.id)
     join public.persons p on p.id = hm.person_id and hm.relation = 'child'
     join public.memberships m on m.person_id = p.id
     where parent.email = 'parent.famille@test.local' order by p.first_name $$,
  $$ values ('Léa', 'Famille', 'child', 'v1', true, true, true), ('Noah', 'Famille', 'child', 'v1', true, true, true) $$,
  'les enfants : sans compte, nom du parent, statut enfant, consentement du parent avec son identité');

set local role service_role;
select throws_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Parent', 'Grand', 'male',
  'parent.grand@test.local', null, null, null, 'newcomer', 'v1',
  jsonb_build_array(jsonb_build_object('first_name', 'Ado', 'birth_date', (current_date - interval '15 years')::date))) $$,
  '23514', null, 'un jeune de 15 ans ne s''inscrit pas comme enfant (il s''inscrit lui-même)');
reset role;
select is((select count(*)::int from public.persons where email = 'parent.grand@test.local'), 0,
  'tout ou rien : le parent n''est pas créé non plus');

-- L'âge d'autonomie vient des réglages de l'église
update public.church_settings set youth_autonomy_age = 12 where church_id = '0c000000-0000-4000-8000-000000000001';
set local role service_role;
select throws_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Parent', 'Douze', 'male',
  'parent.douze@test.local', null, null, null, 'newcomer', 'v1',
  jsonb_build_array(jsonb_build_object('first_name', 'Treize', 'birth_date', (current_date - interval '13 years')::date))) $$,
  '23514', null, 'autonomie à 12 ans (réglage) : un enfant de 13 ans n''est pas inscrit par un parent');
select lives_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Jeune', 'Treize', 'male',
  'jeune.treize@test.local', null, (current_date - interval '13 years')::date, null, 'newcomer', 'v1') $$,
  'autonomie à 12 ans : un jeune de 13 ans s''inscrit lui-même');
select throws_ok($$ select public.register_newcomer('0c000000-0000-4000-8000-000000000001', null, 'Trop', 'Nombreux', 'male',
  'trop@test.local', null, null, null, 'newcomer', 'v1',
  (select jsonb_agg(jsonb_build_object('first_name', 'E' || i, 'birth_date', (current_date - interval '3 years')::date))
   from generate_series(1, 11) i)) $$,
  '23514', null, 'onze enfants : refusé');
reset role;

select ok(exists (select 1 from public.audit_log where table_name = 'household_members' and action = 'insert'),
  'audit_log : les foyers sont journalisés');

select * from finish();
rollback;
