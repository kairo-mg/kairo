-- Lot 22 · Le direct (V06-11, V06-12), le rappel des anniversaires (V06-10) et les annonces côté fidèle (V06-09).
-- Personnes fictives créées dans la transaction. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(51);

-- Une session active par compte (my_session_is_active), comme message_sending.test.sql
create temporary table lot22_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot22_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot22_sessions;
create function tests.lot22_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot22_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table lot22_ids (cle text primary key, id uuid);
grant select, insert, update on lot22_ids to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Les plateformes du direct (V06-11)
-- ---------------------------------------------------------------------------
-- Lot V1b : la communauté de démonstration de la planche (0a0f1a00-…, supabase/seeds/planche-fidele.sql) a les siens,
-- fictifs ; le compte porte sur les communautés de test habituelles.
select is((select count(*)::integer from public.live_platforms
           where community_id in ('0a000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000002')), 0,
  'décision 21 : aucun lien du direct au départ (saisis par l''église au lancement)');

select tests.lot22_login('media@test.local');
select lives_ok($$ insert into lot22_ids select 'facebook', public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'Facebook', 'https://facebook.com/eglise-fictive', 0) $$,
  'l''équipe média ajoute une plateforme');
select throws_ok($$ select public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'Site',
  'http://exemple.test/direct', 1) $$, '23514', null, 'un lien sans https : refusé');
select throws_ok($$ select public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'Piège',
  'javascript:alert(1)', 1) $$, '23514', null, 'un lien javascript: refusé');
select tests.clear_authentication();

select tests.lot22_login('pasteur@test.local');
select lives_ok($$ insert into lot22_ids select 'youtube', public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'YouTube', 'https://youtube.com/@eglise-fictive', 1) $$,
  'le pasteur aussi');
select lives_ok($$ insert into lot22_ids select 'tiktok', public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'TikTok', 'https://tiktok.com/@eglise-fictive', 2) $$, '... une troisième');
select tests.clear_authentication();

select tests.lot22_login('media@test.local', 'aal1');
select throws_ok($$ select public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'Autre',
  'https://exemple.test', 3) $$, '42501', null, 'sans double authentification : refusé');
select tests.clear_authentication();
select tests.lot22_login('accueil@test.local');
select throws_ok($$ select public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'Autre',
  'https://exemple.test', 3) $$, '42501', null, 'l''accueil ne gère pas le direct');
select tests.clear_authentication();
select tests.lot22_login('fidele@test.local', 'aal1');
select throws_ok($$ select public.save_live_platform('0c000000-0000-4000-8000-000000000001', 'Autre',
  'https://exemple.test', 3) $$, '42501', null, 'un fidèle non plus');
select throws_ok($$ insert into public.live_platforms (community_id, church_id, name, url)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'X', 'https://x.test') $$,
  '42501', null, 'aucune écriture directe dans la table');
select is((select count(*)::integer from public.live_platforms), 3, 'un fidèle de l''église lit les liens');
select tests.clear_authentication();

select tests.lot22_login('media@test.local');
select lives_ok($$ select public.archive_live_platform((select id from lot22_ids where cle = 'tiktok')) $$,
  'l''équipe média retire une plateforme (archivée, jamais effacée)');
select is((select count(*)::integer from public.live_platforms), 3, '... elle la voit encore, archivée');
select tests.clear_authentication();
select tests.lot22_login('fidele@test.local', 'aal1');
select is((select count(*)::integer from public.live_platforms), 2, '... le fidèle ne la voit plus');
select tests.clear_authentication();
select tests.lot22_login('superadmin-test@test.local');
select is((select count(*)::integer from public.live_platforms), 0, 'une autre communauté ne lit rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. « On est en direct » (V06-11) : la séance et la notification à tous (V06-12)
-- ---------------------------------------------------------------------------
select tests.lot22_login('fidele@test.local', 'aal1');
select throws_ok($$ select public.start_live('0c000000-0000-4000-8000-000000000001',
  array[(select id from lot22_ids where cle = 'facebook')]) $$, '42501', null, 'un fidèle ne lance pas le direct');
select tests.clear_authentication();

select tests.lot22_login('media@test.local');
select throws_ok($$ select public.start_live('0c000000-0000-4000-8000-000000000001',
  array[(select id from lot22_ids where cle = 'tiktok')]) $$, '23514', null, 'une plateforme retirée : refusée');
select throws_ok($$ select public.start_live('0c000000-0000-4000-8000-000000000001', array[]::uuid[]) $$,
  '23514', null, 'aucune plateforme cochée : refusé');
select lives_ok($$ insert into lot22_ids select 'seance', public.start_live('0c000000-0000-4000-8000-000000000001',
  array[(select id from lot22_ids where cle = 'youtube'), (select id from lot22_ids where cle = 'facebook')]) $$,
  'l''équipe média lance le direct');
select is(public.start_live('0c000000-0000-4000-8000-000000000001',
  array[(select id from lot22_ids where cle = 'facebook')]), (select id from lot22_ids where cle = 'seance'),
  'appuyer deux fois : la même séance');
select tests.clear_authentication();

select is((select count(*)::integer from public.notifications where live_session_id = (select id from lot22_ids where cle = 'seance')),
  (select count(*)::integer from public.memberships m join public.persons p on p.id = m.person_id
   where m.church_id = '0c000000-0000-4000-8000-000000000001' and m.archived_at is null
     and m.status not in ('transferred', 'left') and p.user_id is not null and p.anonymized_at is null),
  'une notification par fidèle qui a un compte, une seule fois');
select ok(not exists (select 1 from public.notifications n join public.persons p on p.id = n.person_id
  where n.live_session_id = (select id from lot22_ids where cle = 'seance') and p.user_id is null),
  '... jamais à une personne sans compte (l''enfant du foyer)');

select tests.lot22_login('fidele@test.local', 'aal1');
select is((select id from public.current_live_session('0c000000-0000-4000-8000-000000000001')),
  (select id from lot22_ids where cle = 'seance'), 'le fidèle voit le direct en cours');
select is((select live_platforms from public.my_notifications('0a000000-0000-4000-8000-000000000001')
  where kind = 'live'), array['Facebook', 'YouTube'], '... et sa notification nomme les plateformes, dans l''ordre');
select tests.clear_authentication();

-- Une séance oubliée : plus « en direct » après 6 heures ; relancer la ferme et en ouvre une autre
update public.live_sessions set started_at = now() - interval '7 hours'
where id = (select id from lot22_ids where cle = 'seance');
select tests.lot22_login('fidele@test.local', 'aal1');
select is_empty($$ select * from public.current_live_session('0c000000-0000-4000-8000-000000000001') $$,
  'une séance ouverte depuis plus de 6 heures n''est plus en direct');
select tests.clear_authentication();
select tests.lot22_login('media@test.local');
select isnt(public.start_live('0c000000-0000-4000-8000-000000000001',
  array[(select id from lot22_ids where cle = 'facebook')]), (select id from lot22_ids where cle = 'seance'),
  'relancer après un oubli : une nouvelle séance');
select ok(public.end_live('0c000000-0000-4000-8000-000000000001'), 'l''équipe média arrête le direct');
select is_empty($$ select * from public.current_live_session('0c000000-0000-4000-8000-000000000001') $$,
  '... plus de direct en cours');
select tests.clear_authentication();
select tests.lot22_login('accueil@test.local');
select throws_ok($$ select public.end_live('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'l''accueil n''arrête pas le direct');
select tests.clear_authentication();

-- Module « Direct » désactivé (règle 11)
update kairo.community_modules set enabled = false
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'live';
select tests.lot22_login('fidele@test.local', 'aal1');
select is((select count(*)::integer from public.live_platforms), 0, 'module « Direct » inactif : aucun lien lisible');
select is_empty($$ select * from public.my_notifications('0a000000-0000-4000-8000-000000000001') where kind = 'live' $$,
  '... ni notification du direct');
select tests.clear_authentication();
select tests.lot22_login('media@test.local');
select throws_ok($$ select public.start_live('0c000000-0000-4000-8000-000000000001',
  array[(select id from lot22_ids where cle = 'facebook')]) $$, '42501', null, '... ni lancement');
select tests.clear_authentication();
update kairo.community_modules set enabled = true
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'live';

-- ---------------------------------------------------------------------------
-- 3. Le rappel des anniversaires (V06-10)
-- ---------------------------------------------------------------------------
-- fidele@ (Tribu 1, menée par tribu@) est né un 20 octobre ; une personne fictive de Tribu 1 un 29 février
update public.persons set birth_date = '1990-10-20' where id = 'ad000000-0000-4000-8000-000000000009';
insert into public.persons (id, community_id, first_name, last_name, birth_date)
values ('a2300000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'Bissextile', 'Fictive', '2000-02-29');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church)
values ('a2310000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
        '0c000000-0000-4000-8000-000000000001', 'a2300000-0000-4000-8000-000000000001', 'member', true);
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
        'a2310000-0000-4000-8000-000000000001', 'tribe', 'd1000000-0000-4000-8000-000000000001', 'active');

select is(public.generate_birthday_reminders('2027-10-20 16:00+00'), 0,
  'module « Anniversaires » inactif (données de test) : aucun rappel');
update kairo.community_modules set enabled = true
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'birthdays';

select is(public.generate_birthday_reminders('2027-10-20 10:00+00'), 0, 'à 6 h, heure de Montréal : pas encore');
select is(public.generate_birthday_reminders('2027-10-20 12:00+00'), 1, 'à 8 h : un rappel');
select results_eq($$ select p.email, n.birthday_membership_id, n.birthday_on from public.notifications n
  join public.persons p on p.id = n.person_id where n.kind = 'birthday' $$,
  $$ values ('tribu@test.local'::text, 'ae000000-0000-4000-8000-000000000009'::uuid, '2027-10-20'::date) $$,
  '... au responsable de SA tribu, pour ce membre, ce jour-là (ni au pasteur, ni à l''accueil)');
select is(public.generate_birthday_reminders('2027-10-20 20:00+00'), 0, 'une seule fois par jour');
select is(public.generate_birthday_reminders('2027-10-21 12:00+00'), 0, 'le lendemain : rien');

select is(public.generate_birthday_reminders('2027-02-28 15:00+00'), 1, 'né un 29 février : fêté le 28 en 2027');
select is(public.generate_birthday_reminders('2028-02-28 15:00+00'), 0, '... mais pas le 28 en 2028 (bissextile)');
select is(public.generate_birthday_reminders('2028-02-29 15:00+00'), 1, '... le 29');

select tests.lot22_login('tribu@test.local');
select results_eq($$ select first_name, last_name, birthday_on from public.my_notifications('0a000000-0000-4000-8000-000000000001')
  where kind = 'birthday' and membership_id = 'ae000000-0000-4000-8000-000000000009' $$,
  $$ values ('Fidèle'::text, 'Test'::text, '2027-10-20'::date) $$,
  'le responsable lit le rappel : le nom et le jour, jamais l''année de naissance');
select tests.clear_authentication();
select tests.lot22_login('fidele@test.local', 'aal1');
select throws_ok($$ select public.generate_birthday_reminders() $$, '42501', null,
  'personne ne lance le rappel depuis l''API (tâche planifiée seulement)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Les annonces côté fidèle (V06-09) : un fidèle ne lit que les messages qui lui sont destinés
-- ---------------------------------------------------------------------------
select tests.lot22_login('pasteur@test.local');
select public.send_message('a2400000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
  'Rencontre de tribu (fictif)', 'Texte fictif.', '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000001"}}', true);
select public.send_message('a2400000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-000000000001',
  'Pas sur l''accueil (fictif)', 'Texte fictif.', '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000001"}}', false);
select tests.clear_authentication();

select tests.lot22_login('fidele@test.local', 'aal1');
select results_eq($$ select title, show_on_home, target_type, target_name, read_at is null
  from public.my_messages('0a000000-0000-4000-8000-000000000001', 'a2400000-0000-4000-8000-000000000001') $$,
  $$ values ('Rencontre de tribu (fictif)'::text, true, 'tribe'::text, 'Tribu 1'::text, true) $$,
  'le fidèle de Tribu 1 lit le message, avec le nom de sa tribu');
select ok(exists (select 1 from public.my_messages('0a000000-0000-4000-8000-000000000001', null, true)
  where id = 'a2400000-0000-4000-8000-000000000001'), 'sur l''accueil : le message que l''auteur y affiche');
select ok(not exists (select 1 from public.my_messages('0a000000-0000-4000-8000-000000000001', null, true)
  where id = 'a2400000-0000-4000-8000-000000000002'), '... pas les autres (ils restent dans « Messages et annonces »)');
select lives_ok($$ select public.mark_message_read('a2400000-0000-4000-8000-000000000001') $$, '... et l''ouvre');
select ok((select read_at is not null from public.my_messages('0a000000-0000-4000-8000-000000000001',
  'a2400000-0000-4000-8000-000000000001')) and (select read_at is not null from public.notifications
  where message_id = 'a2400000-0000-4000-8000-000000000001'), '... le message et sa notification sont lus');
select tests.clear_authentication();

select tests.lot22_login('media@test.local', 'aal1');
select is_empty($$ select * from public.my_messages('0a000000-0000-4000-8000-000000000001',
  'a2400000-0000-4000-8000-000000000001') $$, 'un fidèle de Tribu 2 ne le lit pas');
select throws_ok($$ select public.mark_message_read('a2400000-0000-4000-8000-000000000001') $$, '42501', null,
  '... ni ne le marque comme lu');
select tests.clear_authentication();

update kairo.community_modules set enabled = false
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'announcements';
select tests.lot22_login('fidele@test.local', 'aal1');
select is_empty($$ select * from public.my_messages('0a000000-0000-4000-8000-000000000001') $$,
  'module « Annonces » inactif : plus de messages');
select tests.clear_authentication();

select * from finish();
rollback;
