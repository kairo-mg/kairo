-- Lot 24 · Notifications Web Push (V06-18) : appareils, préférences, heures calmes, file d'envoi, avis d'accès sensible.
-- Personnes fictives du jeu de test ; tout est annulé à la fin. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(64);

create temporary table lot24_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot24_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot24_sessions;
create function tests.lot24_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot24_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table lot24_ids (cle text primary key, id uuid);
grant select, insert, update on lot24_ids to authenticated, service_role;
-- Midi et 23 h aujourd'hui, heure de l'église (America/Toronto)
create temporary table lot24_horloge as
  select (date_trunc('day', now() at time zone 'America/Toronto') + interval '12 hours') at time zone 'America/Toronto' as midi,
         (date_trunc('day', now() at time zone 'America/Toronto') + interval '23 hours') at time zone 'America/Toronto' as nuit;
grant select on lot24_horloge to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 1. Les tables : RLS, aucune écriture directe
-- ---------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass), 'RLS : appareils');
select ok((select relrowsecurity from pg_class where oid = 'public.notification_preferences'::regclass), 'RLS : préférences');
select ok((select relrowsecurity from pg_class where oid = 'public.push_deliveries'::regclass), 'RLS : file d''envoi');
select ok(not has_table_privilege('authenticated', 'public.push_deliveries', 'select'),
  'la file n''est lisible par aucune session');

-- ---------------------------------------------------------------------------
-- 2. Les appareils
-- ---------------------------------------------------------------------------
select tests.lot24_login('fidele@test.local', 'aal1');
select lives_ok($$ insert into lot24_ids select 'appareil', public.save_push_subscription(
  '0c000000-0000-4000-8000-000000000001', 'https://push.exemple.test/abonnement/1', 'B' || repeat('A', 86), repeat('a', 22)) $$,
  'le fidèle enregistre son téléphone');
select is((select count(*)::integer from public.push_subscriptions), 1, '... et le voit');
select throws_ok($$ select public.save_push_subscription('0c000000-0000-4000-8000-000000000001',
  'http://push.exemple.test/2', 'B' || repeat('A', 86), repeat('a', 22)) $$, '23514', null,
  'une adresse sans https : refusée');
select throws_ok($$ select public.save_push_subscription('0c000000-0000-4000-8000-000000000001',
  'https://push.exemple.test/3', 'trop-court', repeat('a', 22)) $$, '23514', null, 'une clé invalide : refusée');
select throws_ok($$ insert into public.push_subscriptions (community_id, church_id, person_id, endpoint, p256dh, auth)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
          'ad000000-0000-4000-8000-000000000002', 'https://push.exemple.test/4', 'B' || repeat('A', 86), repeat('a', 22)) $$,
  '42501', null, 'aucune écriture directe : personne n''abonne quelqu''un d''autre');
select tests.clear_authentication();

select tests.lot24_login('superadmin-test@test.local');
select throws_ok($$ select public.save_push_subscription('0c000000-0000-4000-8000-000000000001',
  'https://push.exemple.test/5', 'B' || repeat('A', 86), repeat('a', 22)) $$, '42501', null,
  'une autre communauté ne s''abonne pas à cette église');
select is((select count(*)::integer from public.push_subscriptions), 0, '... et ne lit aucun appareil');
select tests.clear_authentication();

select tests.lot24_login('pasteur@test.local');
select is((select count(*)::integer from public.push_subscriptions), 0, 'le pasteur ne lit pas les appareils du fidèle');
select is(public.remove_push_subscription('https://push.exemple.test/abonnement/1'), false,
  '... ni ne peut les retirer');
-- Le téléphone partagé : le pasteur se connecte sur le même navigateur
select lives_ok($$ select public.save_push_subscription('0c000000-0000-4000-8000-000000000001',
  'https://push.exemple.test/abonnement/1', 'B' || repeat('C', 86), repeat('c', 22)) $$,
  'le même appareil, une autre personne connectée');
select is((select count(*)::integer from public.push_subscriptions), 1, '... l''appareil passe au pasteur');
select tests.clear_authentication();
select tests.lot24_login('fidele@test.local', 'aal1');
select is((select count(*)::integer from public.push_subscriptions), 0, '... le fidèle ne le reçoit plus');
-- Dix appareils au plus
select lives_ok($$ select public.save_push_subscription('0c000000-0000-4000-8000-000000000001',
  'https://push.exemple.test/fidele/' || i, 'B' || repeat('A', 86), repeat('a', 22)) from generate_series(1, 12) i $$,
  'douze enregistrements');
select is((select count(*)::integer from public.push_subscriptions), 10, '... dix appareils gardés');
select is(public.remove_push_subscription((select endpoint from public.push_subscriptions limit 1)), true,
  'le fidèle retire un de ses appareils');
select is((select count(*)::integer from public.push_subscriptions), 9, '... il est supprimé');
select tests.clear_authentication();
select tests.lot24_login('pasteur@test.local');
select is(public.remove_push_subscription(null, (select id from lot24_ids where cle = 'appareil')), true,
  'retrait par l''identifiant gardé dans le cookie (déconnexion)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Les préférences
-- ---------------------------------------------------------------------------
select tests.lot24_login('fidele@test.local', 'aal1');
select results_eq($$ select announcements, groups, live, alerts, quiet_hours, quiet_start, quiet_end, live_during_quiet
  from public.my_notification_preferences('0c000000-0000-4000-8000-000000000001') $$,
  $$ values (true, true, true, true, true, '22:00'::time, '07:00'::time, false) $$,
  'par défaut : tout est permis, heures calmes de 22 h à 7 h, pas de direct la nuit');
select lives_ok($$ select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  true, true, false, true, true, '21:30', '06:30', false) $$, 'le fidèle coupe le direct et change ses heures calmes');
select results_eq($$ select live, quiet_start from public.my_notification_preferences('0c000000-0000-4000-8000-000000000001') $$,
  $$ values (false, '21:30'::time) $$, '... c''est enregistré');
select throws_ok($$ select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  true, true, true, true, true, '07:00', '07:00', false) $$, '23514', null, 'une plage vide : refusée');
select throws_ok($$ update public.notification_preferences set live = true $$, '42501', null,
  'aucune écriture directe dans les préférences');
select tests.clear_authentication();
select tests.lot24_login('pasteur@test.local');
select is((select count(*)::integer from public.notification_preferences), 0, 'le pasteur ne lit pas les préférences du fidèle');
select tests.clear_authentication();
select tests.lot24_login('superadmin-test@test.local');
select is((select count(*)::integer from public.my_notification_preferences('0c000000-0000-4000-8000-000000000001')), 0,
  'une autre communauté : rien');
select tests.clear_authentication();
-- Le fidèle remet le direct pour la suite
select tests.lot24_login('fidele@test.local', 'aal1');
select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  true, true, true, true, true, '22:00', '07:00', false);
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Les heures calmes
-- ---------------------------------------------------------------------------
select is(public.quiet_hours_end('2026-11-26 04:00+00', 'America/Toronto', '22:00', '07:00'),
  '2026-11-26 12:00+00'::timestamptz, '23 h : reporté à 7 h le lendemain matin');
select is(public.quiet_hours_end('2026-11-26 11:30+00', 'America/Toronto', '22:00', '07:00'),
  '2026-11-26 12:00+00'::timestamptz, '6 h 30 : reporté à 7 h le jour même');
select is(public.quiet_hours_end('2026-11-26 17:00+00', 'America/Toronto', '22:00', '07:00'), null,
  'midi : pas d''heures calmes');
select is(public.quiet_hours_end('2026-11-26 12:00+00', 'America/Toronto', '22:00', '07:00'), null,
  '7 h pile : c''est fini');
select is(public.quiet_hours_end('2026-11-26 19:00+00', 'America/Toronto', '13:00', '15:00'),
  '2026-11-26 20:00+00'::timestamptz, 'une plage dans la journée (13 h à 15 h)');
select is(public.quiet_hours_end('2026-07-01 03:00+00', 'America/Toronto', '22:00', '07:00'),
  '2026-07-01 11:00+00'::timestamptz, 'l''été (heure avancée) : 7 h à Toronto, 11 h UTC');

-- ---------------------------------------------------------------------------
-- 5. La file d'envoi
-- ---------------------------------------------------------------------------
-- Un direct en cours (postgres : comme start_live)
insert into public.live_platforms (id, community_id, church_id, name, url) values
  ('a2400000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000001', 'Plateforme (fictive)', 'https://video.exemple.test/eglise');
insert into public.live_sessions (id, community_id, church_id, started_by, platform_ids) values
  ('a2400000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000008',
   array['a2400000-0000-4000-8000-000000000001'::uuid]);
-- Le fidèle (9 appareils) et le trésorier (aucun) reçoivent la notification du direct
insert into public.notifications (id, community_id, church_id, person_id, kind, live_session_id) values
  ('a2400000-0000-4000-8000-000000000011', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000009', 'live', 'a2400000-0000-4000-8000-000000000002'),
  ('a2400000-0000-4000-8000-000000000012', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000005', 'live', 'a2400000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.push_deliveries
  where notification_id in ('a2400000-0000-4000-8000-000000000011', 'a2400000-0000-4000-8000-000000000012')
    and status = 'pending'), 2, 'chaque notification entre dans la file');
update public.push_deliveries set created_at = (select nuit from lot24_horloge) - interval '1 minute';

select tests.lot24_login('fidele@test.local', 'aal1');
select throws_ok($$ select * from public.claim_push_deliveries(10) $$, '42501', null,
  'une session ne prend jamais un lot');
select throws_ok($$ select public.finish_push_deliveries('{}', '{}', '{}') $$, '42501', null, '... ni ne note un envoi');
select tests.clear_authentication();

-- La nuit : reporté à 7 h (le fidèle n'accepte pas le direct la nuit)
set local role service_role;
select is((select count(*)::integer from public.claim_push_deliveries(50, (select nuit from lot24_horloge))), 0,
  '23 h : rien ne part');
reset role;
select is((select status from public.push_deliveries where notification_id = 'a2400000-0000-4000-8000-000000000012'),
  'skipped', 'le trésorier n''a aucun appareil : écarté');
select is((select not_before from public.push_deliveries where notification_id = 'a2400000-0000-4000-8000-000000000011'),
  (select (date_trunc('day', nuit at time zone 'America/Toronto') + interval '1 day 7 hours') at time zone 'America/Toronto'
   from lot24_horloge), 'le direct du fidèle : reporté à 7 h');

-- Le fidèle accepte le direct pendant les heures calmes
select tests.lot24_login('fidele@test.local', 'aal1');
select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  true, true, true, true, true, '22:00', '07:00', true);
select tests.clear_authentication();
update public.push_deliveries set not_before = null where notification_id = 'a2400000-0000-4000-8000-000000000011';
set local role service_role;
create temporary table lot24_lot on commit drop as
  select * from public.claim_push_deliveries(50, (select nuit from lot24_horloge));
reset role;
select is((select count(*)::integer from lot24_lot), 1, 'direct accepté la nuit : il part');
select is((select jsonb_array_length(subscriptions) from lot24_lot), 9, '... vers ses 9 appareils');
select is((select live_platforms from lot24_lot), array['Plateforme (fictive)'], '... avec le nom des plateformes');
select is((select status from public.push_deliveries where notification_id = 'a2400000-0000-4000-8000-000000000011'),
  'sending', '... il est pris');
-- Un appareil du fidèle qui existe encore (les douze ont la même date : on ne sait pas lesquels ont été gardés)
create temporary table lot24_expire as
  select endpoint from public.push_subscriptions where person_id = 'ad000000-0000-4000-8000-000000000009' limit 1;
grant select on lot24_expire to service_role;
set local role service_role;
select is((select count(*)::integer from public.claim_push_deliveries(50, (select nuit from lot24_horloge))), 0,
  'un second traitement ne le reprend pas');
select lives_ok($$ select public.finish_push_deliveries('{}', array['a2400000-0000-4000-8000-000000000011'::uuid],
  array[(select endpoint from lot24_expire)]) $$, 'un échec, un appareil expiré');
reset role;
select is((select status from public.push_deliveries where notification_id = 'a2400000-0000-4000-8000-000000000011'),
  'pending', '... l''échec repart dans la file');
select is((select count(*)::integer from public.push_subscriptions where person_id = 'ad000000-0000-4000-8000-000000000009'),
  8, '... l''appareil expiré est supprimé');
set local role service_role;
select is((select count(*)::integer from public.claim_push_deliveries(50, (select nuit from lot24_horloge))), 1, 'deuxième essai');
select public.finish_push_deliveries(array['a2400000-0000-4000-8000-000000000011'::uuid], '{}', '{}');
reset role;
select is((select status from public.push_deliveries where notification_id = 'a2400000-0000-4000-8000-000000000011'),
  'sent', '... parti');

-- Un type refusé : écarté
select tests.lot24_login('fidele@test.local', 'aal1');
select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  true, true, false, true, true, '22:00', '07:00', false);
select tests.clear_authentication();
-- (une autre séance pour le second direct)
insert into public.live_sessions (id, community_id, church_id, started_by, platform_ids, ended_at) values
  ('a2400000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000008',
   array['a2400000-0000-4000-8000-000000000001'::uuid], now());
insert into public.notifications (id, community_id, church_id, person_id, kind, live_session_id) values
  ('a2400000-0000-4000-8000-000000000014', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000009', 'live', 'a2400000-0000-4000-8000-000000000003');
update public.push_deliveries set created_at = (select midi from lot24_horloge) - interval '1 minute'
  where notification_id = 'a2400000-0000-4000-8000-000000000014';
set local role service_role;
select is((select count(*)::integer from public.claim_push_deliveries(50, (select midi from lot24_horloge))), 0,
  'direct coupé dans les préférences : rien ne part');
reset role;
select is((select status from public.push_deliveries where notification_id = 'a2400000-0000-4000-8000-000000000014'),
  'skipped', '... écarté');
-- Trop ancien
update public.push_deliveries set status = 'pending', created_at = (select midi from lot24_horloge) - interval '4 hours'
  where notification_id = 'a2400000-0000-4000-8000-000000000014';
select tests.lot24_login('fidele@test.local', 'aal1');
select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  true, true, true, true, true, '22:00', '07:00', false);
select tests.clear_authentication();
set local role service_role;
select is((select count(*)::integer from public.claim_push_deliveries(50, (select midi from lot24_horloge))), 0,
  'un direct de plus de 3 heures ne part plus');
reset role;

-- ---------------------------------------------------------------------------
-- 6. Les avis d'accès sensible (décision 21)
-- ---------------------------------------------------------------------------
insert into public.sensitive_access_grants (id, community_id, church_id, grantee_membership_id, scope, granted_by, reason)
values ('a2400000-0000-4000-8000-000000000021', '0a000000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000003', 'pastoral_notes',
  'ad000000-0000-4000-8000-000000000002', 'Accompagnement (fictif)');
select is((select array_agg(person_id order by person_id) from public.notifications
  where access_grant_id = 'a2400000-0000-4000-8000-000000000021'),
  array['ad000000-0000-4000-8000-000000000002'::uuid, 'ad000000-0000-4000-8000-000000000003'::uuid],
  'accès accordé : un avis à la personne et au pasteur principal');
update public.sensitive_access_grants set revoked_at = now(), revoked_by = 'ad000000-0000-4000-8000-000000000002'
  where id = 'a2400000-0000-4000-8000-000000000021';
select is((select count(*)::integer from public.notifications
  where access_grant_id = 'a2400000-0000-4000-8000-000000000021' and notice_action = 'revoked'), 2,
  'accès retiré : un nouvel avis aux deux');
insert into public.member_roles (id, community_id, church_id, membership_id, role) values
  ('a2400000-0000-4000-8000-000000000031', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009', 'treasurer');
select is((select count(*)::integer from public.notifications where member_role_id = 'a2400000-0000-4000-8000-000000000031'),
  2, 'rôle sensible attribué (trésorier) : deux avis');
insert into public.member_roles (id, community_id, church_id, membership_id, role) values
  ('a2400000-0000-4000-8000-000000000032', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009', 'media');
select is((select count(*)::integer from public.notifications where member_role_id = 'a2400000-0000-4000-8000-000000000032'),
  0, 'un rôle non sensible (média) : aucun avis');

select tests.lot24_login('fidele@test.local', 'aal1');
select results_eq($$ select kind, notice_action, notice_subject, notice_role from public.my_notifications('0a000000-0000-4000-8000-000000000001')
  where kind = 'role_notice' $$, $$ values ('role_notice'::text, 'granted'::text, 'Fidèle Test'::text, 'treasurer'::text) $$,
  'le fidèle lit son avis : rôle et nom');
select tests.clear_authentication();
select tests.lot24_login('adjoint@test.local');
select results_eq($$ select notice_action, notice_scope from public.my_notifications('0a000000-0000-4000-8000-000000000001')
  where kind = 'access_notice' order by notice_action $$,
  $$ values ('granted'::text, 'pastoral_notes'::text), ('revoked'::text, 'pastoral_notes'::text) $$,
  'l''adjoint lit les avis de l''accès aux notes');
select tests.clear_authentication();
select tests.lot24_login('media@test.local');
select is((select count(*)::integer from public.notifications where kind in ('access_notice', 'role_notice')), 0,
  'personne d''autre ne lit ces avis');
select tests.clear_authentication();

-- Un avis passe même si le type « alertes » est coupé, et même la nuit
select tests.lot24_login('fidele@test.local', 'aal1');
select public.set_my_notification_preferences('0c000000-0000-4000-8000-000000000001',
  false, false, false, false, true, '22:00', '07:00', false);
select tests.clear_authentication();
update public.push_deliveries d set created_at = (select nuit from lot24_horloge) - interval '1 minute'
  from public.notifications n where n.id = d.notification_id and n.member_role_id = 'a2400000-0000-4000-8000-000000000031';
set local role service_role;
select is((select count(*)::integer from public.claim_push_deliveries(50, (select nuit from lot24_horloge)) where kind = 'role_notice'),
  1, 'l''avis d''un rôle sensible au fidèle part, la nuit et tout coupé (il ne se désactive pas)');
reset role;

-- ---------------------------------------------------------------------------
-- 7. La suppression d'une fiche (Loi 25) efface ses appareils et ses préférences
-- ---------------------------------------------------------------------------
update public.persons set anonymized_at = now() where id = 'ad000000-0000-4000-8000-000000000009';
select is((select count(*)::integer from public.push_subscriptions where person_id = 'ad000000-0000-4000-8000-000000000009')
  + (select count(*)::integer from public.notification_preferences where person_id = 'ad000000-0000-4000-8000-000000000009'),
  0, 'fiche supprimée : appareils et préférences effacés');

-- ---------------------------------------------------------------------------
-- 8. Le réveil de la file : sans adresse ni secret dans le coffre, rien n'est appelé
-- ---------------------------------------------------------------------------
select is(private.request_push_queue(), false, 'base locale sans configuration : aucun appel');
select ok(exists (select 1 from cron.job where jobname = 'push-deliveries'), 'la tâche planifiée existe');

select * from finish();
rollback;
