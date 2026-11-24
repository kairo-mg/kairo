-- V05-10 · Archiver et restaurer une fiche : qui peut, ce qui change, ce qui est gardé, ce qui revient.
-- seed.sql : fidele@ (ae…09, membre, « Tribu 1 », sans rôle) ; tribu@ (ae000001…04, responsable de « Tribu 1 »).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(26);

-- Trois notes pastorales fictives sur fidele@ : ordinaire, en conservation légale, et déjà restreinte et échue
insert into public.pastoral_notes (id, community_id, church_id, membership_id, author_person_id, body, restricted, legal_hold, erase_after) values
  ('a9000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000009', 'ad000001-0000-4000-8000-000000000003', 'Note fictive.', false, false, null),
  ('a9000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000009', 'ad000001-0000-4000-8000-000000000003', 'Note fictive gardée.', false, true, null),
  ('a9000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000009', 'ad000001-0000-4000-8000-000000000003', 'Note fictive échue.', true, false,
   now() - interval '1 day');
insert into public.absence_alerts (community_id, church_id, membership_id, for_person_id, weeks_absent, created_for_date) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009',
   'ad000001-0000-4000-8000-000000000003', 2, current_date - 3);

-- ---------------------------------------------------------------------------
-- 1. Qui peut archiver
-- ---------------------------------------------------------------------------
select tests.authenticate_as('media@test.local');
select throws_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null, 'le média : refusé');
select tests.clear_authentication();
select tests.authenticate_as('accueil@test.local');
select throws_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null, 'l''accueil : refusé');
select tests.clear_authentication();
select tests.authenticate_as('tribu@test.local');
select throws_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'le responsable de la tribu : refusé');
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local', 'aal1');
select throws_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'le pasteur sans double authentification : refusé');
select tests.clear_authentication();
select tests.authenticate_as('superadmin-test@test.local');
select throws_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'le super admin d''une AUTRE communauté : refusé');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ select public.archive_membership('ae000001-0000-4000-8000-000000000004') $$, '23503', null,
  'une personne qui a encore un rôle : refusé (le retirer d''abord)');
select throws_ok($$ update public.memberships set archived_at = now() where id = 'ae000000-0000-4000-8000-000000000009' $$,
  '42501', null, 'archiver par écriture directe : refusé');

-- ---------------------------------------------------------------------------
-- 2. Archiver
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, 'le pasteur archive la fiche');
select tests.clear_authentication();

select results_eq(
  $$ select status::text, archived_at is not null from public.memberships where id = 'ae000000-0000-4000-8000-000000000009' $$,
  $$ values ('left', true) $$, 'statut « Parti », fiche archivée');
select results_eq(
  $$ select old_status::text, reason, changed_by_person_id from public.membership_status_history
     where membership_id = 'ae000000-0000-4000-8000-000000000009' and reason = 'archive' $$,
  $$ values ('member', 'archive', 'ad000000-0000-4000-8000-000000000002'::uuid) $$,
  'l''historique dit qui a archivé, et le statut d''avant');
select is((select status from public.group_members where membership_id = 'ae000000-0000-4000-8000-000000000009'
  and group_type = 'tribe' order by decided_at desc nulls last limit 1), 'left', 'la personne quitte sa tribu (historique gardé)');
select results_eq(
  $$ select restricted, erase_after::date from public.pastoral_notes where id = 'a9000000-0000-4000-8000-000000000001' $$,
  $$ values (true, (now() + interval '5 years')::date) $$,
  'ses notes vont au dossier restreint, à effacer après la durée de conservation (5 ans)');
select is((select erase_after < now() from public.pastoral_notes where id = 'a9000000-0000-4000-8000-000000000003'), true,
  'une note déjà restreinte garde sa date');
select is((select status from public.absence_alerts where membership_id = 'ae000000-0000-4000-8000-000000000009'
  and created_for_date = current_date - 3), 'done',
  'son alerte d''absence ouverte est close');
select ok(exists (select 1 from public.household_members where person_id = 'ad000000-0000-4000-8000-000000000009'),
  'son foyer est gardé');

select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ select public.archive_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'archiver une fiche déjà archivée : même réponse qu''un refus');
select ok(exists (select 1 from public.memberships where id = 'ae000000-0000-4000-8000-000000000009'),
  'le pasteur retrouve la fiche archivée (pour la restaurer)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Restaurer
-- ---------------------------------------------------------------------------
select tests.authenticate_as('media@test.local');
select throws_ok($$ select public.restore_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'le média ne restaure pas');
select tests.clear_authentication();

select tests.authenticate_as('superadmin@test.local');
select lives_ok($$ select public.restore_membership('ae000000-0000-4000-8000-000000000009') $$, 'le super admin restaure la fiche');
select throws_ok($$ select public.restore_membership('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'restaurer une fiche active : refusé');
select tests.clear_authentication();

select results_eq(
  $$ select status::text, archived_at is null from public.memberships where id = 'ae000000-0000-4000-8000-000000000009' $$,
  $$ values ('member', true) $$, 'le statut d''avant revient');
select results_eq(
  $$ select old_status::text, new_status::text, changed_by_person_id from public.membership_status_history
     where membership_id = 'ae000000-0000-4000-8000-000000000009' and reason = 'restore' $$,
  $$ values ('left', 'member', 'ad000000-0000-4000-8000-000000000004'::uuid) $$,
  'motif « restore » dans l''historique, avec son auteur');
select results_eq(
  $$ select restricted, erase_after from public.pastoral_notes where id = 'a9000000-0000-4000-8000-000000000001' $$,
  $$ values (false, null::timestamptz) $$, 'la note ordinaire sort du dossier restreint');
select is((select restricted from public.pastoral_notes where id = 'a9000000-0000-4000-8000-000000000002'), true,
  'une note en conservation légale reste restreinte');
select is((select restricted from public.pastoral_notes where id = 'a9000000-0000-4000-8000-000000000003'), true,
  'une note qui a passé sa date d''effacement ne revient pas');
select is((select count(*)::int from public.group_members where membership_id = 'ae000000-0000-4000-8000-000000000009'
  and status = 'active'), 0, 'les adhésions aux groupes ne reviennent pas toutes seules');

select * from finish();
rollback;
