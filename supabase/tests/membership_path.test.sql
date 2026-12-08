-- V05-08, V05-09, V05-14 · Étapes exigées, étapes franchies, officialisation par le pasteur principal, passage à 18 ans.
-- seed.sql : pasteur@ = pasteur PRINCIPAL ; adjoint@ = pasteur adjoint ; fidele@ (ae…09) dans « Tribu 1 », dont tribu@
-- est responsable ; media@ (ae…08) dans « Tribu 2 » ; enfant de fidele@ (ae000002…01, 7 ans).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(34);

-- fidele@ passe à l'assemblée pour les besoins du test
update public.memberships set status = 'assembly' where id = 'ae000000-0000-4000-8000-000000000009';

-- ---------------------------------------------------------------------------
-- 1. V05-08 · Les étapes exigées (réglage de l'église)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin@test.local');
select lives_ok($$ select public.set_membership_requirements('0c000000-0000-4000-8000-000000000001',
  array['tribe', 'baptism', 'tribe']) $$, 'le super admin règle les étapes exigées');
select is((select membership_requirements from public.church_settings where church_id = '0c000000-0000-4000-8000-000000000001'),
  '["baptism", "tribe"]'::jsonb, 'dans l''ordre du catalogue, sans doublon');
select throws_ok($$ select public.set_membership_requirements('0c000000-0000-4000-8000-000000000001', array['diplome']) $$,
  '23514', null, 'une étape inconnue est refusée');
select tests.clear_authentication();

select tests.authenticate_as('adjoint@test.local');
select throws_ok($$ select public.set_membership_requirements('0c000000-0000-4000-8000-000000000001', array['baptism']) $$,
  '42501', null, 'le pasteur adjoint ne règle pas les étapes');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local', 'aal1');
select throws_ok($$ select public.set_membership_requirements('0c000000-0000-4000-8000-000000000001', array['baptism']) $$,
  '42501', null, 'le pasteur principal sans double authentification : refusé');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Les étapes franchies
-- ---------------------------------------------------------------------------
select tests.authenticate_as('tribu@test.local');
select lives_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000009', 'integration', true) $$,
  'le responsable de la tribu note le parcours d''intégration');
select lives_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000009', 'integration', true) $$,
  'noter deux fois : sans erreur');
select is((select count(*)::int from public.membership_steps where membership_id = 'ae000000-0000-4000-8000-000000000009'
  and archived_at is null), 1, '... et une seule étape active');
select throws_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000008', 'baptism', true) $$,
  '42501', null, 'responsable de tribu : jamais pour une personne d''une autre tribu');
select throws_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000009', 'tribe', true) $$,
  '23514', null, 'la tribu se constate, elle ne se coche pas');
select throws_ok($$ insert into public.membership_steps (community_id, church_id, membership_id, step_key)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
          'ae000000-0000-4000-8000-000000000009', 'baptism') $$, '42501', null, 'écriture directe : refusée');
select tests.clear_authentication();

select tests.authenticate_as('media@test.local');
select throws_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000009', 'baptism', true) $$,
  '42501', null, 'le média ne note pas d''étape');
select is((select count(*)::int from public.membership_steps), 0, 'le média ne lit pas les étapes');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select throws_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000009', 'baptism', true) $$,
  '42501', null, 'l''accueil ne note pas d''étape');
select is((select count(*)::int from public.membership_steps), 0, 'l''accueil ne lit pas les étapes (décision 25)');
select tests.clear_authentication();

select tests.authenticate_as('fidele@test.local', 'aal1');
select is((select count(*)::int from public.membership_steps), 1, 'la personne lit ses propres étapes');
select is((select count(*)::int from public.membership_path('ae000000-0000-4000-8000-000000000009')), 4,
  '... et son parcours (les quatre étapes du catalogue)');
select tests.clear_authentication();

select tests.authenticate_as('media@test.local');
select is((select count(*)::int from public.membership_path('ae000000-0000-4000-8000-000000000009')), 0,
  'le parcours d''un autre : rien (pas de lecture hors périmètre)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. V05-09 · L'officialisation (exigées : baptême et tribu ; fidele@ a sa tribu, pas encore le baptême)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local');
select results_eq(
  $$ select step_key, required, done from public.membership_path('ae000000-0000-4000-8000-000000000009') $$,
  $$ values ('integration', false, true), ('baptism', true, false), ('commitment', false, false), ('tribe', true, true) $$,
  'le parcours : exigée ou non, franchie ou non (la tribu est constatée)');
select throws_ok($$ select public.officialize_member('ae000000-0000-4000-8000-000000000009') $$,
  '23514', null, 'une étape exigée manque : refusé côté serveur');
select lives_ok($$ select public.record_membership_step('ae000000-0000-4000-8000-000000000009', 'baptism', true) $$,
  'le pasteur note le baptême');
select tests.clear_authentication();

select tests.authenticate_as('adjoint@test.local');
select throws_ok($$ select public.officialize_member('ae000000-0000-4000-8000-000000000009') $$,
  '42501', null, 'le pasteur adjoint n''officialise pas');
select tests.clear_authentication();
select tests.authenticate_as('superadmin@test.local');
select throws_ok($$ select public.officialize_member('ae000000-0000-4000-8000-000000000009') $$,
  '42501', null, 'le super admin n''officialise pas');
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local', 'aal1');
select throws_ok($$ select public.officialize_member('ae000000-0000-4000-8000-000000000009') $$,
  '42501', null, 'le pasteur principal sans double authentification : refusé');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.officialize_member('ae000000-0000-4000-8000-000000000009') $$,
  'le pasteur principal officialise, étapes franchies');
select tests.clear_authentication();
select is((select status::text from public.memberships where id = 'ae000000-0000-4000-8000-000000000009'), 'member',
  'la personne est membre');
select results_eq(
  $$ select old_status::text, reason, changed_by_person_id from public.membership_status_history
     where membership_id = 'ae000000-0000-4000-8000-000000000009' and new_status = 'member' and reason = 'officialisation' $$,
  $$ values ('assembly', 'officialisation', 'ad000000-0000-4000-8000-000000000002'::uuid) $$,
  'journalisé dans l''historique : motif et auteur (le pasteur principal)');
select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ select public.officialize_member('ae000000-0000-4000-8000-000000000009') $$,
  '23514', null, 'déjà membre : refusé');
select throws_ok($$ select public.officialize_member('ae000002-0000-4000-8000-000000000001') $$,
  '23514', null, 'un enfant ne s''officialise pas');

-- Les comptes par statut : aucun nom
select ok((select sum(total) from public.membership_status_counts('0c000000-0000-4000-8000-000000000001')) > 0,
  'le pasteur voit le nombre de personnes par statut');
select tests.clear_authentication();
select tests.authenticate_as('media@test.local');
select is((select count(*)::int from public.membership_status_counts('0c000000-0000-4000-8000-000000000001')), 0,
  'le média : aucun compte');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. V05-14 · À 18 ans, un enfant passe à l'assemblée
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.promote_adults(timestamptz)', 'execute'), false,
  'un compte connecté ne lance pas le passage à 18 ans');
update public.persons set birth_date = current_date - interval '18 years' where id = 'ad000002-0000-4000-8000-000000000001';
select is(public.promote_adults(), 1, 'un enfant qui a 18 ans aujourd''hui passe à l''assemblée');
select is((select reason from public.membership_status_history
  where membership_id = 'ae000002-0000-4000-8000-000000000001' and new_status = 'assembly'), 'adult_18',
  'motif « adult_18 » dans l''historique');

select * from finish();
rollback;
