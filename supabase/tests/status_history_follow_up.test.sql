-- V05-05, V05-06, V05-07 · Historique des statuts, passage automatique à « assemblée », fidèles à suivre.
-- seed.sql : fidele@ (ae…09) dans « Tribu 1 » (responsable : tribu@), media@ (ae…08) dans « Tribu 2 » ;
-- connexion@ (ae…01) sans tribu ; module Suivi pastoral actif à Vases d'honneur.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(34);

-- Une session active par compte (can_follow_absence exige my_session_is_active), comme absence_notifications.test.sql
create temporary table suivi_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on suivi_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from suivi_sessions;
create function tests.suivi_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.suivi_sessions where email = p_email)))::text, true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. V05-06 · L'historique s'écrit tout seul
-- ---------------------------------------------------------------------------
select ok(exists (select 1 from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000009'),
  'chaque appartenance existante a sa première ligne d''historique');

update public.memberships set status = 'assembly' where id = 'ae000000-0000-4000-8000-000000000001';
select results_eq(
  $$ select old_status::text, new_status::text, reason from public.membership_status_history
     where membership_id = 'ae000000-0000-4000-8000-000000000001' order by changed_at desc, old_status nulls last limit 1 $$,
  $$ values ('member', 'assembly', 'manual') $$, 'un changement de statut écrit ancien, nouveau et motif « manual »');

select set_config('kairo.status_reason', 'officialisation', true);
update public.memberships set status = 'member' where id = 'ae000000-0000-4000-8000-000000000001';
select set_config('kairo.status_reason', '', true);
select is((select reason from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000001'
  and new_status = 'member' and old_status = 'assembly'), 'officialisation', 'le motif déclaré par la fonction est gardé');

select lives_ok($$ update public.memberships set status = 'member' where id = 'ae000000-0000-4000-8000-000000000001' $$,
  'mettre le même statut : accepté');
select is((select count(*)::int from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000001'),
  3, '... mais aucune ligne de plus (ce n''est pas un changement)');

select set_config('kairo.status_reason', 'inventé', true);
select throws_ok($$ update public.memberships set status = 'assembly' where id = 'ae000000-0000-4000-8000-000000000001' $$,
  '23514', null, 'un motif inconnu est refusé (et le changement avec)');
select set_config('kairo.status_reason', '', true);

-- Lecture
select tests.authenticate_as('fidele@test.local', 'aal1');
select is((select count(distinct membership_id)::int from public.membership_status_history),
  2, 'le fidèle lit son historique (et celui de son enfant, V03-05), rien d''autre');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select ok((select count(*) from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000009') > 0,
  'le pasteur lit l''historique d''un fidèle de son église');
select throws_ok($$ insert into public.membership_status_history (community_id, church_id, membership_id, new_status)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
          'ae000000-0000-4000-8000-000000000009', 'member') $$,
  '42501', null, 'écriture directe dans l''historique : refusée, même au pasteur');
select tests.clear_authentication();

select tests.authenticate_as('tribu@test.local');
select ok((select count(*) from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000009') > 0,
  'le responsable de tribu lit l''historique d''un membre de SA tribu');
select is((select count(*)::int from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000008'),
  0, '... jamais celui d''une autre tribu');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select is((select count(*)::int from public.membership_status_history where membership_id = 'ae000000-0000-4000-8000-000000000009'),
  0, 'l''accueil ne lit pas l''historique (décision 25 : projections minimales)');
select tests.clear_authentication();

select tests.authenticate_as('superadmin-test@test.local');
select is((select count(*)::int from public.membership_status_history where community_id = '0a000000-0000-4000-8000-000000000001'),
  0, 'une autre communauté : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. V05-07 · Nouveau venu -> assemblée après 90 jours et au moins une présence
-- ---------------------------------------------------------------------------
insert into public.service_types (id, community_id, church_id, name) values
  ('5e000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Culte (test)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('5e000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   '5e000000-0000-4000-8000-000000000001', 'Culte (test)', now() - interval '120 days', 90, 'church', '');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location) values
  ('5e000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   '5e000000-0000-4000-8000-000000000002', '5e000000-0000-4000-8000-000000000001', 'Culte (test)',
   now() - interval '80 days', now() - interval '80 days' + interval '90 minutes', now() - interval '80 days', 'church', '');

-- Quatre personnes fictives : arrivée il y a 100 jours avec présence, 100 jours sans présence, 50 jours avec présence,
-- et un visiteur de 100 jours avec présence
insert into public.persons (id, community_id, first_name, last_name, phone) values
  ('ad000005-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'Cent', 'Présent', '450 555-0101'),
  ('ad000005-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'Cent', 'Absent', '450 555-0102'),
  ('ad000005-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', 'Cinquante', 'Présent', '450 555-0103'),
  ('ad000005-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-000000000001', 'Visiteur', 'Présent', '450 555-0104');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at) values
  ('ae000005-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000005-0000-4000-8000-000000000001', 'newcomer', true, now() - interval '100 days'),
  ('ae000005-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000005-0000-4000-8000-000000000002', 'newcomer', true, now() - interval '100 days'),
  ('ae000005-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000005-0000-4000-8000-000000000003', 'newcomer', true, now() - interval '50 days'),
  ('ae000005-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000005-0000-4000-8000-000000000004', 'visitor', false, now() - interval '100 days');
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor, recorded_at)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', '5e000000-0000-4000-8000-000000000003',
       p, 'manual', false, now() - interval '80 days'
from unnest(array['ad000005-0000-4000-8000-000000000001', 'ad000005-0000-4000-8000-000000000003',
                  'ad000005-0000-4000-8000-000000000004']::uuid[]) as p;

select is(has_function_privilege('authenticated', 'public.promote_newcomers(timestamptz)', 'execute'), false,
  'un compte connecté ne lance pas le passage automatique (le job seulement)');
select is(public.promote_newcomers(), 1, 'le job fait passer une seule personne');
select is((select status::text from public.memberships where id = 'ae000005-0000-4000-8000-000000000001'), 'assembly',
  '100 jours et une présence : assemblée');
select results_eq(
  $$ select old_status::text, new_status::text, reason, changed_by_person_id is null from public.membership_status_history
     where membership_id = 'ae000005-0000-4000-8000-000000000001' and reason = 'newcomer_90_days' $$,
  $$ values ('newcomer', 'assembly', 'newcomer_90_days', true) $$,
  'l''historique dit pourquoi, sans auteur (un job)');
select is((select status::text from public.memberships where id = 'ae000005-0000-4000-8000-000000000002'), 'newcomer',
  '100 jours sans aucune présence : reste nouveau venu');
select is((select status::text from public.memberships where id = 'ae000005-0000-4000-8000-000000000003'), 'newcomer',
  '50 jours : reste nouveau venu');
select is((select status::text from public.memberships where id = 'ae000005-0000-4000-8000-000000000004'), 'visitor',
  'un visiteur ne devient jamais assemblée');
select is(public.promote_newcomers(), 0, 'relancé le même jour : rien de plus');
select ok(exists (select 1 from cron.job where jobname = 'promote-newcomers'), 'le job quotidien est planifié');

-- ---------------------------------------------------------------------------
-- 3. V05-05 · Fidèles à suivre
-- ---------------------------------------------------------------------------
-- Une alerte ouverte pour fidele@ (Tribu 1), reçue par tribu@ ; un nouveau venu arrivé il y a 5 jours (sans tribu)
insert into public.absence_alerts (community_id, church_id, membership_id, for_person_id, weeks_absent, created_for_date) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009',
   'ad000001-0000-4000-8000-000000000003', 2, current_date - 3);
update public.memberships set joined_at = now() - interval '5 days'
where id = 'ae000005-0000-4000-8000-000000000003';

select tests.suivi_login('tribu@test.local');
select results_eq(
  $$ select first_name, reason, weeks_absent, state from public.follow_up_list('0c000000-0000-4000-8000-000000000001') $$,
  $$ values ('Fidèle', 'absence', 2, 'to_call') $$,
  'responsable de tribu : l''absent de SA tribu, « à appeler » ; pas le nouveau venu hors de sa tribu');
select tests.clear_authentication();

-- Un appel noté après l'alerte : « appel fait », avec sa date
insert into public.pastoral_visits (community_id, church_id, membership_id, author_person_id, kind, happened_on, summary) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009',
   'ad000001-0000-4000-8000-000000000003', 'call', current_date - 1, 'Appel fictif.');

select tests.suivi_login('pasteur@test.local');
select results_eq(
  $$ select first_name, state, last_contact_on from public.follow_up_list('0c000000-0000-4000-8000-000000000001')
     where reason = 'absence' $$,
  $$ values ('Fidèle'::text, 'call_done'::text, current_date - 1) $$, 'pasteur : « appel fait », avec la date du contact');
select results_eq(
  $$ select first_name, state from public.follow_up_list('0c000000-0000-4000-8000-000000000001') where reason = 'newcomer' $$,
  $$ values ('Cinquante'::text, 'to_welcome'::text) $$, 'pasteur : le nouveau venu récent, « à accueillir »');
select ok(not exists (select 1 from public.follow_up_list('0c000000-0000-4000-8000-000000000001') l
  where l.membership_id = 'ae000005-0000-4000-8000-000000000002'), 'un nouveau venu arrivé il y a 100 jours n''y est plus');
select tests.clear_authentication();

select tests.suivi_login('media@test.local');
select is((select count(*)::int from public.follow_up_list('0c000000-0000-4000-8000-000000000001')), 0, 'le média : rien');
select throws_ok($$ select public.close_absence_alert('ae000000-0000-4000-8000-000000000009') $$, '42501', null,
  'le média ne clôt pas un suivi');
select tests.clear_authentication();

select tests.suivi_login('accueil@test.local');
select is((select count(*)::int from public.follow_up_list('0c000000-0000-4000-8000-000000000001')), 0, 'l''accueil : rien');
select tests.clear_authentication();

select tests.suivi_login('tribu@test.local', 'aal1');
select is((select count(*)::int from public.follow_up_list('0c000000-0000-4000-8000-000000000001')), 0,
  'sans double authentification : rien');
select tests.clear_authentication();

select tests.suivi_login('superadmin@test.local');
select is((select count(*)::int from public.follow_up_list('0c000000-0000-4000-8000-000000000001')), 0,
  'le super admin n''a pas le suivi pastoral (décision 21)');
select tests.clear_authentication();

select tests.suivi_login('tribu@test.local');
select is(public.close_absence_alert('ae000000-0000-4000-8000-000000000009'), 1, 'le responsable clôt le suivi');
select is((select count(*)::int from public.follow_up_list('0c000000-0000-4000-8000-000000000001')), 0,
  '... et la personne quitte la liste');
select tests.clear_authentication();

-- Module Suivi pastoral désactivé : plus rien
update kairo.community_modules set enabled = false
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'pastoral_care';
select tests.suivi_login('pasteur@test.local');
select is((select count(*)::int from public.follow_up_list('0c000000-0000-4000-8000-000000000001')), 0,
  'module Suivi pastoral désactivé : liste fermée (règle 11)');
select tests.clear_authentication();

select * from finish();
rollback;
