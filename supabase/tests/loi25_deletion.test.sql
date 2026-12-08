-- V05-11, V05-12 · Suppression Loi 25 (anonymisation) et effacement des dossiers restreints échus.
-- seed.sql : connexion@ (ad…01, compte ab…01, appartenance ae…01 « Fidèle Connexion », sans rôle ni foyer) ;
-- fidele@ (ad…09) responsable d'un foyer avec un enfant ; tribu@ (ae000001…04) responsable de tribu.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(33);

-- Données fictives sur connexion@ : deux notes (l'une sera gardée), une visite, une déclaration d'absence, une invitation
insert into public.pastoral_notes (id, community_id, church_id, membership_id, author_person_id, body) values
  ('a9000001-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002', 'Note fictive à effacer.'),
  ('a9000001-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002', 'Note fictive à garder.');
insert into public.pastoral_visits (community_id, church_id, membership_id, author_person_id, kind, happened_on, summary) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000002', 'call', current_date, 'Appel fictif.');
insert into public.absence_notices (community_id, church_id, membership_id, person_id, kind, starts_on, ends_on)
select m.community_id, m.church_id, m.id, m.person_id, 'travel', current_date + 1, current_date + 2
from public.memberships m where m.id = 'ae000000-0000-4000-8000-000000000001';
insert into public.invitations (community_id, church_id, email, first_name, last_name, role, token_hash, expires_at) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'connexion@test.local',
   'Fidèle', 'Connexion', 'welcome', repeat('c', 64), now() + interval '1 day');
-- Une modification de la fiche, pour que le journal contienne son courriel
update public.persons set phone = '450 555-0199' where id = 'ad000000-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- 1. La conservation légale d'une note : le pasteur principal seulement
-- ---------------------------------------------------------------------------
select tests.authenticate_as('adjoint@test.local');
select throws_ok($$ select public.set_pastoral_note_legal_hold('a9000001-0000-4000-8000-000000000002', true) $$,
  '42501', null, 'le pasteur adjoint ne garde pas une note');
select tests.clear_authentication();
select tests.authenticate_as('superadmin@test.local');
select throws_ok($$ select public.set_pastoral_note_legal_hold('a9000001-0000-4000-8000-000000000002', true) $$,
  '42501', null, 'le super admin ne garde pas une note (il ne lit pas les notes, décision 21)');
select is((select count(*)::int from public.pastoral_note_legal_holds('ae000000-0000-4000-8000-000000000001')), 0,
  'le super admin ne voit pas quelles notes sont gardées');
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.set_pastoral_note_legal_hold('a9000001-0000-4000-8000-000000000002', true) $$,
  'le pasteur principal garde une note');
select results_eq($$ select note_id from public.pastoral_note_legal_holds('ae000000-0000-4000-8000-000000000001') $$,
  array['a9000001-0000-4000-8000-000000000002'::uuid], '... et la voit marquée');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Qui supprime, et les refus
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local');
select throws_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000001', 'Fidèle Connexion') $$,
  '42501', null, 'le pasteur ne supprime pas une fiche (le super admin seulement)');
select tests.clear_authentication();
select tests.authenticate_as('superadmin@test.local', 'aal1');
select throws_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000001', 'Fidèle Connexion') $$,
  '42501', null, 'le super admin sans double authentification : refusé');
select tests.clear_authentication();
select tests.authenticate_as('superadmin-test@test.local');
select throws_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000001', 'Fidèle Connexion') $$,
  '42501', null, 'le super admin d''une autre communauté : refusé');
select tests.clear_authentication();

select tests.authenticate_as('superadmin@test.local');
select throws_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000001', 'Fidèle Connex') $$,
  '23514', null, 'une confirmation qui n''est pas le nom complet : refusé');
select throws_ok($$ select public.delete_person_loi25('ae000001-0000-4000-8000-000000000004', 'Tribu Test') $$,
  '23503', null, 'une personne qui a un rôle : refusé');
select throws_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000009', 'Fidèle Test') $$,
  '23503', null, 'une personne responsable d''un foyer avec des enfants : refusé');
select is((select first_name from public.persons where id = 'ad000000-0000-4000-8000-000000000001'), 'Fidèle',
  'après un refus, rien n''a changé');

-- ---------------------------------------------------------------------------
-- 3. La suppression
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000001', '  fidèle   CONNEXION ') $$,
  'le super admin supprime la fiche (nom confirmé, majuscules et espaces ignorés)');
select tests.clear_authentication();

select results_eq(
  $$ select first_name, last_name, email, phone, birth_date, sex, user_id, anonymized_at is not null
     from public.persons where id = 'ad000000-0000-4000-8000-000000000001' $$,
  $$ values ('Personne'::text, 'anonyme'::text, null::text, null::text, null::date, null::text, null::uuid, true) $$,
  'la fiche est anonyme : ni nom, ni courriel, ni téléphone, ni naissance, ni sexe, ni compte');
select is((select count(*)::int from auth.users where id = 'ab000000-0000-4000-8000-000000000001'), 0,
  'son compte est supprimé (il ne servait à aucune autre fiche)');
select results_eq(
  $$ select status::text, archived_at is not null from public.memberships where id = 'ae000000-0000-4000-8000-000000000001' $$,
  $$ values ('left', true) $$, 'son appartenance est archivée');
select is((select count(*)::int from public.pastoral_notes where id = 'a9000001-0000-4000-8000-000000000001'), 0,
  'la note ordinaire est effacée');
select results_eq(
  $$ select legal_hold, restricted from public.pastoral_notes where id = 'a9000001-0000-4000-8000-000000000002' $$,
  $$ values (true, true) $$, 'la note gardée par le pasteur principal reste, au dossier restreint');
select is((select count(*)::int from public.pastoral_visits where membership_id = 'ae000000-0000-4000-8000-000000000001'), 0,
  'ses visites et appels sont effacés');
select is((select count(*)::int from public.absence_notices where membership_id = 'ae000000-0000-4000-8000-000000000001'), 0,
  'ses déclarations d''absence sont effacées');
select ok((select email like 'supprime-%@anonyme.invalid' and first_name = 'Personne' from public.invitations
  where token_hash = repeat('c', 64)), 'l''invitation à son adresse est anonymisée');

select is((select count(*)::int from public.audit_log where community_id = '0a000000-0000-4000-8000-000000000001'
  and (before::text ilike '%connexion@test.local%' or after::text ilike '%connexion@test.local%'
       or before::text like '%450 555-0199%' or after::text like '%450 555-0199%')), 0,
  'le journal ne contient plus son courriel ni son téléphone');
select ok((select count(*) from public.audit_log where table_name = 'persons'
  and row_id = 'ad000000-0000-4000-8000-000000000001') > 0, '... mais garde la trace (qui, quand, quoi)');
select ok((select bool_and(coalesce(after, before) = '{"anonymise": true}'::jsonb) from public.audit_log
  where table_name = 'persons' and row_id = 'ad000000-0000-4000-8000-000000000001'),
  'les valeurs de sa fiche dans le journal sont remplacées par le marqueur');

select tests.authenticate_as('superadmin@test.local');
select throws_ok($$ select public.delete_person_loi25('ae000000-0000-4000-8000-000000000001', 'Personne anonyme') $$,
  '23514', null, 'supprimer deux fois : refusé');
select throws_ok($$ select public.restore_membership('ae000000-0000-4000-8000-000000000001') $$,
  '23514', null, 'une fiche supprimée ne se restaure jamais');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Le journal reste immuable en dehors de la procédure
-- ---------------------------------------------------------------------------
select throws_ok($$ update public.audit_log set before = '{"anonymise": true}', masked = true
  where id = (select id from public.audit_log where before is not null limit 1) $$,
  '42501', null, 'sans la procédure, même le propriétaire ne modifie pas le journal');
select set_config('kairo.loi25_redaction', 'on', true);
select throws_ok($$ update public.audit_log set action = 'delete'
  where id = (select id from public.audit_log limit 1) $$,
  '42501', null, 'même pendant la procédure, seules les valeurs peuvent être effacées');
select throws_ok($$ delete from public.audit_log where id = (select id from public.audit_log limit 1) $$,
  '42501', null, '... et rien ne s''efface');
select set_config('kairo.loi25_redaction', '', true);

-- ---------------------------------------------------------------------------
-- 5. V05-12 · L'effacement des dossiers restreints échus
-- ---------------------------------------------------------------------------
insert into public.pastoral_notes (id, community_id, church_id, membership_id, author_person_id, body, restricted, legal_hold, erase_after) values
  ('a9000002-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000008', 'ad000000-0000-4000-8000-000000000002', 'Échue.', true, false, now() - interval '1 day'),
  ('a9000002-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000008', 'ad000000-0000-4000-8000-000000000002', 'Pas encore.', true, false, now() + interval '1 day'),
  ('a9000002-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000008', 'ad000000-0000-4000-8000-000000000002', 'Gardée.', true, true, now() - interval '1 day'),
  ('a9000002-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000008', 'ad000000-0000-4000-8000-000000000002', 'Active.', false, false, null);

select is(has_function_privilege('authenticated', 'public.erase_expired_restricted_notes(timestamptz)', 'execute'), false,
  'un compte connecté ne lance pas l''effacement');
select is(public.erase_expired_restricted_notes(), 1, 'le job efface une seule note : la restreinte échue');
select results_eq(
  $$ select body from public.pastoral_notes where id::text like 'a9000002-%' order by body $$,
  array['Active.', 'Gardée.', 'Pas encore.'], 'restent : la note active, la gardée, celle qui n''est pas échue');
select ok(exists (select 1 from public.audit_log where table_name = 'pastoral_notes'
  and row_id = 'a9000002-0000-4000-8000-000000000001' and action = 'delete' and masked),
  'l''effacement est journalisé, sans le texte');

select * from finish();
rollback;
