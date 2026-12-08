-- V06-04, V06-05, V06-08 · Messages et destinataires, centre de notifications, consentement aux courriels d'annonces.
-- seed.sql : message a1…01 envoyé par le pasteur (ad…02) à « Lecteur » (accueil-fidele@, ad000003…01) et « Lectrice »
-- (accueil-mobile@, ad000003…02), avec leurs notifications.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(31);

-- Une session active par compte (my_notifications exige my_session_is_active), comme absence_notifications.test.sql
create temporary table lot20_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot20_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot20_sessions;
create function tests.lot20_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot20_sessions where email = p_email)))::text, true);
end;
$$;

-- Un brouillon du pasteur, avec (par erreur) une ligne de destinataire : un brouillon ne se lit jamais par un destinataire
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience) values
  ('a1000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000002', 'Brouillon (fictif)', 'Pas encore envoyé.', '{"cible": {"type": "church"}}');
insert into public.message_recipients (community_id, church_id, message_id, person_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
   'ad000003-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------------
-- 1. V06-05 · Messages et destinataires
-- ---------------------------------------------------------------------------
select throws_ok($$ insert into public.messages (community_id, church_id, author_person_id, title, body, audience) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002',
   'T', 'B', '[]') $$, '23514', null, 'une audience qui n''est pas un objet avec « cible » : refusée');
select throws_ok($$ insert into public.messages (community_id, church_id, author_person_id, title, body, audience, channels) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002',
   'T', 'B', '{"cible": {"type": "church"}}', array['sms']) $$, '23514', null, 'un canal inconnu : refusé');

select tests.lot20_login('accueil-fidele@test.local', 'aal1');
select results_eq($$ select title from public.messages $$, array['Repas communautaire (fictif)'],
  'un destinataire lit le message reçu, jamais le brouillon');
select is((select count(*)::int from public.message_recipients), 2, 'un destinataire lit SES lignes de destinataire');
select tests.clear_authentication();

select tests.lot20_login('fidele@test.local', 'aal1');
select is((select count(*)::int from public.messages), 0, 'un fidèle qui ne l''a pas reçu : rien');
select tests.clear_authentication();

select tests.lot20_login('pasteur@test.local');
select is((select count(*)::int from public.messages), 2, 'l''auteur lit ses messages (envoyé et brouillon)');
select is((select count(*)::int from public.message_recipients where message_id = 'a1000000-0000-4000-8000-000000000001'), 2,
  'l''auteur voit l''état des envois de son message');
select throws_ok($$ insert into public.messages (community_id, church_id, author_person_id, title, body, audience) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002',
   'T', 'B', '{"cible": {"type": "church"}}') $$, '42501', null, 'écriture directe : refusée, même à l''auteur');
select tests.clear_authentication();

select tests.lot20_login('adjoint@test.local');
select is((select count(*)::int from public.messages), 0, 'un autre pasteur ne lit pas les messages d''un autre auteur');
select tests.clear_authentication();
select tests.lot20_login('superadmin-test@test.local');
select is((select count(*)::int from public.message_recipients), 0, 'une autre communauté : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. V06-04 · Le centre de notifications
-- ---------------------------------------------------------------------------
select tests.lot20_login('accueil-fidele@test.local', 'aal1');
select results_eq(
  $$ select kind, message_title, read_at is null from public.my_notifications('0a000000-0000-4000-8000-000000000001') $$,
  $$ values ('message'::text, 'Repas communautaire (fictif)'::text, true) $$, 'la personne voit sa notification, non lue');
select lives_ok($$ select public.mark_notification_read((select id from public.notifications limit 1)) $$,
  'elle la marque comme lue');
select is((select read_at is not null from public.my_notifications('0a000000-0000-4000-8000-000000000001')), true, '... et elle est lue');
select tests.clear_authentication();

select tests.lot20_login('accueil-mobile@test.local', 'aal1');
select throws_ok($$ select public.mark_notification_read((select n.id from public.notifications n
  where n.person_id = 'ad000003-0000-4000-8000-000000000001')) $$, '42501', null,
  'marquer la notification d''un autre : refusé');
select is(public.mark_all_notifications_read('0a000000-0000-4000-8000-000000000001'), 1, '« tout marquer comme lu » : la sienne');
select tests.clear_authentication();

select tests.lot20_login('fidele@test.local', 'aal1');
select is((select count(*)::int from public.my_notifications('0a000000-0000-4000-8000-000000000001')), 0,
  'un fidèle sans notification : liste vide');
select tests.clear_authentication();

-- Une alerte d'absence pour tribu@ (responsable de « Tribu 1 ») : elle apparaît dans le même centre
insert into public.absence_alerts (community_id, church_id, membership_id, for_person_id, weeks_absent, created_for_date) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009',
   'ad000001-0000-4000-8000-000000000003', 2, current_date - 3);
select tests.lot20_login('tribu@test.local');
select ok(exists (select 1 from public.my_notifications('0a000000-0000-4000-8000-000000000001')
  where kind = 'absence_alert' and first_name = 'Fidèle' and weeks_absent = 2 and read_at is null),
  'les alertes d''absence sont dans le même centre');
select tests.clear_authentication();

select throws_ok($$ insert into public.notifications (community_id, church_id, person_id, kind) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000003-0000-4000-8000-000000000001',
   'message') $$, '23514', null, 'une notification de message sans message : refusée');
select throws_ok($$ insert into public.notifications (community_id, church_id, person_id, kind, message_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000003-0000-4000-8000-000000000001',
   'message', 'a1000000-0000-4000-8000-000000000001') $$, '23505', null, 'une seule notification par message et par personne');

-- ---------------------------------------------------------------------------
-- 3. V06-08 · Le consentement aux courriels d'annonces et le désabonnement
-- ---------------------------------------------------------------------------
select tests.lot20_login('accueil-fidele@test.local', 'aal1');
select lives_ok($$ select public.set_my_email_announcements('0c000000-0000-4000-8000-000000000001', true) $$,
  'la personne accepte les courriels d''annonces de son église');
select results_eq($$ select email_announcements, email_announcements_changed_at is not null from public.memberships
  where id = 'ae000003-0000-4000-8000-000000000001' $$, $$ values (true, true) $$, 'consentement et date enregistrés');
select results_eq($$ select church_name, email_announcements, has_email from public.my_email_preferences('0a000000-0000-4000-8000-000000000001') $$,
  $$ values ('Vases d''honneur Saint-Hyacinthe'::text, true, true) $$, 'ses églises et son choix, rien d''autre');
select throws_ok($$ update public.memberships set email_announcements = false where id = 'ae000003-0000-4000-8000-000000000001' $$,
  '42501', null, 'écriture directe : refusée');
select throws_ok($$ select public.set_my_email_announcements('0c000000-0000-4000-8000-000000000002', true) $$,
  '42501', null, 'une église où elle n''a pas d''appartenance : refusé');
select tests.clear_authentication();

update public.persons set email = null where id = 'ad000003-0000-4000-8000-000000000002';
select tests.lot20_login('accueil-mobile@test.local', 'aal1');
select throws_ok($$ select public.set_my_email_announcements('0c000000-0000-4000-8000-000000000001', true) $$,
  '23514', null, 'sans courriel, pas de consentement aux courriels');
select tests.clear_authentication();

select is(has_function_privilege('anon', 'public.email_unsubscribe_token(uuid)', 'execute'), false,
  'un visiteur ne fabrique pas de lien de désabonnement');
select is(has_schema_privilege('anon', 'private', 'usage') or has_schema_privilege('authenticated', 'private', 'usage'),
  false, 'la clé de signature est hors d''atteinte de l''API');

set local role service_role;
create temporary table lot20_jeton as
  select public.email_unsubscribe_token('ae000003-0000-4000-8000-000000000001') as jeton;
reset role;
grant select on lot20_jeton to anon;

set local role anon;
-- Le dernier caractère est remplacé par un AUTRE (« A », ou « B » s'il valait déjà « A » : sinon, une fois sur 64, le
-- jeton restait intact et le test échouait au hasard)
select is(public.unsubscribe_email_announcements((select overlay(jeton placing
    case when right(jeton, 1) = 'A' then 'B' else 'A' end from length(jeton) for 1) from lot20_jeton)),
  null, 'un lien trafiqué : aucun effet');
select is(public.unsubscribe_email_announcements('pas-un-jeton'), null, 'un lien mal formé : aucun effet');
select is(public.unsubscribe_email_announcements((select jeton from lot20_jeton)), 'Vases d''honneur Saint-Hyacinthe',
  'le vrai lien désabonne, sans connexion, et dit de quelle église');
reset role;
select is((select email_announcements from public.memberships where id = 'ae000003-0000-4000-8000-000000000001'), false,
  'le consentement est retiré');

select * from finish();
rollback;
