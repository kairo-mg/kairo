-- Lot 25 · Série de présences (V06-21, décision 17), carte de membre (V06-20), tables des badges (V06-27).
-- Le calcul est vérifié à une date fixe (samedi 15 juin 2030, midi à Montréal) avec des cultes et des présences créés
-- ici, pour agenda-fidele@ (Montréal, aucune présence dans les données de test). Tout est annulé à la fin.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(57);

create temporary table lot25_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot25_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot25_sessions;
create function tests.lot25_login(p_email text, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot25_sessions where email = p_email)))::text, true);
end;
$$;

-- Montréal (0c…03) et Saint-Hyacinthe (0c…01), même communauté. La personne : agenda-fidele@ (ad00000f…01).
insert into public.service_types (id, community_id, church_id, name) values
  ('a7000025-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Série (fictif)'),
  ('a7000025-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Série (fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('a7100025-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000025-0000-4000-8000-000000000003', 'Série (fictif)', '2030-01-06 10:00', 90, 'church', 'Salle (fictive)'),
  ('a7100025-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a7000025-0000-4000-8000-000000000001', 'Série (fictif)', '2030-01-06 10:00', 90, 'church', 'Salle (fictive)');
create function tests.lot25_culte(p_church uuid, p_local timestamp, p_audience text default 'church') returns uuid
language sql as $$
  insert into public.services (community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
    occurrence_at, audience, audience_id, location)
  values ('0a000000-0000-4000-8000-000000000001', p_church,
          case when p_church = '0c000000-0000-4000-8000-000000000003' then 'a7100025-0000-4000-8000-000000000003'::uuid
               else 'a7100025-0000-4000-8000-000000000001'::uuid end,
          case when p_church = '0c000000-0000-4000-8000-000000000003' then 'a7000025-0000-4000-8000-000000000003'::uuid
               else 'a7000025-0000-4000-8000-000000000001'::uuid end,
          'Série (fictif)', p_local at time zone 'America/Toronto', (p_local + interval '90 minutes') at time zone 'America/Toronto',
          p_local at time zone 'America/Toronto', p_audience,
          case when p_audience = 'tribe' then 'd1000011-0000-4000-8000-000000000001'::uuid end, 'Salle (fictive)')
  returning id;
$$;
create function tests.lot25_present(p_service uuid) returns void language sql as $$
  insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
  select s.community_id, s.church_id, s.id, 'ad00000f-0000-4000-8000-000000000001', 'manual', false
  from public.services s where s.id = p_service;
$$;
create function tests.lot25_serie() returns record language sql as $$
  select s from private.streak('ad00000f-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
    timestamptz '2030-06-15 12:00 America/Toronto') s;
$$;
create function tests.lot25_actuelle() returns integer language sql as $$
  select current_weeks from private.streak('ad00000f-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
    timestamptz '2030-06-15 12:00 America/Toronto');
$$;
-- Les cultes du dimanche de Montréal, du 7 avril au 16 juin 2030 (la semaine en cours finit le 16 juin)
create temporary table lot25_dimanches as
  select d::date as jour, tests.lot25_culte('0c000000-0000-4000-8000-000000000003', d::date + time '10:00') as culte
  from generate_series(date '2030-04-07', date '2030-06-16', interval '7 days') d;

-- ---------------------------------------------------------------------------
-- 1. Le calcul (au moins 8 cas, fiche V06-21)
-- ---------------------------------------------------------------------------
select is(tests.lot25_actuelle(), 0, 'aucune présence : série 0');

select tests.lot25_present(culte) from lot25_dimanches where jour in ('2030-05-26', '2030-06-02', '2030-06-09');
select is(tests.lot25_actuelle(), 3, 'trois dimanches de suite : 3');
select is((select lit from private.streak('ad00000f-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
  timestamptz '2030-06-15 12:00 America/Toronto')), false,
  'la semaine en cours sans présence ne coupe pas la série, la lampe reste éteinte');

select tests.lot25_present(culte) from lot25_dimanches where jour in ('2030-05-05', '2030-05-12');
select is(tests.lot25_actuelle(), 3, 'une semaine absente (19 mai) coupe la série');
select results_eq($$ select record_weeks, record_from, record_to from private.streak('ad00000f-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000003', timestamptz '2030-06-15 12:00 America/Toronto') $$,
  $$ values (3, date '2030-05-26', date '2030-06-09') $$, 'le record et ses dimanches');

-- Absence signalée le 19 mai : la semaine est protégée (ne coupe pas, ne compte pas)
insert into public.absence_notices (community_id, church_id, membership_id, person_id, starts_on, ends_on, kind)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'ae00000f-0000-4000-8000-000000000001',
        'ad00000f-0000-4000-8000-000000000001', '2030-05-17', '2030-05-20', 'travel');
select is(tests.lot25_actuelle(), 5, 'une absence signalée ne coupe pas la série (5, pas 6)');

-- Réglage de l'église : une absence signalée coupe la série
update public.church_settings set streak = '{"excused_keeps": false}' where church_id = '0c000000-0000-4000-8000-000000000003';
select is(tests.lot25_actuelle(), 3, 'réglage « absence signalée » désactivé : la série est coupée');
update public.church_settings set streak = '{}' where church_id = '0c000000-0000-4000-8000-000000000003';
update public.absence_notices set archived_at = now() where person_id = 'ad00000f-0000-4000-8000-000000000001';
select is(tests.lot25_actuelle(), 3, 'une absence annulée ne protège plus');

-- Une pause (voyage) du 18 au 25 mai : protégée
insert into public.streak_pauses (community_id, church_id, person_id, starts_on, ends_on)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
        'ad00000f-0000-4000-8000-000000000001', '2030-05-18', '2030-05-25');
select is(tests.lot25_actuelle(), 5, 'une pause ne coupe pas la série');
update public.streak_pauses set archived_at = now() where person_id = 'ad00000f-0000-4000-8000-000000000001';

-- Présente le 19 mai dans une AUTRE église Vases d'honneur
select tests.lot25_present(tests.lot25_culte('0c000000-0000-4000-8000-000000000001', '2030-05-19 10:00'));
select is(tests.lot25_actuelle(), 6, 'une présence dans une autre église de la communauté compte');
update public.church_settings set streak = '{"other_churches": false}' where church_id = '0c000000-0000-4000-8000-000000000003';
select is(tests.lot25_actuelle(), 3, '... sauf si l''église l''a désactivé');
update public.church_settings set streak = '{}' where church_id = '0c000000-0000-4000-8000-000000000003';

-- Une réunion du mercredi : compte avec « tous les cultes », pas avec « culte du dimanche seulement »
update public.attendances set archived_at = now()
where person_id = 'ad00000f-0000-4000-8000-000000000001' and church_id = '0c000000-0000-4000-8000-000000000001';
select is(tests.lot25_actuelle(), 3, 'une présence archivée ne compte pas');
select tests.lot25_present(tests.lot25_culte('0c000000-0000-4000-8000-000000000003', '2030-05-15 19:00'));
select is(tests.lot25_actuelle(), 6, 'une réunion du mercredi compte (réglage « tous les cultes »)');
update public.church_settings set streak = '{"scope": "sunday"}' where church_id = '0c000000-0000-4000-8000-000000000003';
select is(tests.lot25_actuelle(), 3, '... pas avec « culte du dimanche seulement »');
update public.church_settings set streak = '{}' where church_id = '0c000000-0000-4000-8000-000000000003';

-- Une semaine sans aucun culte à l'église : neutre (le culte du 28 avril est retiré, rien n'est prévu)
select tests.lot25_present(culte) from lot25_dimanches where jour in ('2030-04-21');
update public.services set archived_at = now() where id = (select culte from lot25_dimanches where jour = '2030-04-28');
select is((select record_weeks from private.streak('ad00000f-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000003', timestamptz '2030-06-15 12:00 America/Toronto')), 7,
  'une semaine sans culte ne coupe pas la série (21 avril, puis 5 mai à 9 juin)');

-- Le direct ne compte pas : seule une présence pointée écrit dans attendances (aucune autre source n'est lue)
select is((select count(*)::integer from public.attendances where person_id = 'ad00000f-0000-4000-8000-000000000001'
  and archived_at is null), 7, 'la série ne lit que les présences pointées');

-- Présente cette semaine : la lampe s'allume
select tests.lot25_present(tests.lot25_culte('0c000000-0000-4000-8000-000000000003', '2030-06-12 19:00'));
select results_eq($$ select current_weeks, lit, welcome_back from private.streak('ad00000f-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000003', timestamptz '2030-06-15 12:00 America/Toronto') $$,
  $$ values (8, true, false) $$, 'pointée cette semaine : la lampe s''allume, la série passe à 8');

-- De retour après une coupure : « Content de vous revoir ! »
select tests.lot25_culte('0c000000-0000-4000-8000-000000000003', '2030-06-23 10:00');
select results_eq($$ select current_weeks, lit, welcome_back from private.streak('ad00000f-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000003', timestamptz '2030-06-29 12:00 America/Toronto') $$,
  $$ values (0, false, false) $$, 'un dimanche manqué : la série repart de zéro');
select tests.lot25_present(tests.lot25_culte('0c000000-0000-4000-8000-000000000003', '2030-07-07 10:00'));
select results_eq($$ select current_weeks, lit, welcome_back from private.streak('ad00000f-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000003', timestamptz '2030-07-07 12:00 America/Toronto') $$,
  $$ values (1, true, true) $$, 'de retour : la lampe se rallume (welcome_back)');

-- ---------------------------------------------------------------------------
-- 2. Ma série : privée, module actif
-- ---------------------------------------------------------------------------
select tests.lot25_login('agenda-fidele@test.local');
select results_eq($$ select current_weeks, record_weeks, array_length(last_weeks, 1), last_weeks[12]
  from public.my_streak('0c000000-0000-4000-8000-000000000003', timestamptz '2030-06-15 12:00 America/Toronto') $$,
  $$ values (8, 8, 12, 'present') $$, 'ma série et mes 12 dernières semaines');
select is((select scope || excused_keeps::text || max_pause_weeks || other_churches::text
  from public.my_streak('0c000000-0000-4000-8000-000000000003')), 'alltrue4true', 'les réglages par défaut');
select throws_ok($$ select * from private.streak('ad00000f-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'le calcul pour une autre personne n''est pas exposé');
select tests.clear_authentication();

select tests.lot25_login('serie-fidele@test.local');
select results_eq($$ select current_weeks, lit, record_weeks from public.my_streak('0c000000-0000-4000-8000-000000000003') $$,
  $$ values (3, false, 4) $$, 'données de test : 3 semaines, record 4');
select is_empty($$ select * from public.my_streak('0c000000-0000-4000-8000-000000000001') $$,
  'une église dont on n''est pas membre : rien');
select tests.clear_authentication();

select tests.lot25_login('fidele-test@test.local');
select is_empty($$ select * from public.my_streak('0c000000-0000-4000-8000-000000000003') $$, 'une autre communauté : rien');
select tests.clear_authentication();

select tests.authenticate_as('serie-fidele@test.local', 'aal1');
select is_empty($$ select * from public.my_streak('0c000000-0000-4000-8000-000000000003') $$, 'sans session active : rien');
select tests.clear_authentication();

update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'streak';
select tests.lot25_login('serie-fidele@test.local');
select is_empty($$ select * from public.my_streak('0c000000-0000-4000-8000-000000000003') $$, 'module Série inactif : rien');
select throws_ok($$ select public.pause_my_streak('0c000000-0000-4000-8000-000000000003', current_date + 7) $$,
  '42501', null, 'module Série inactif : pas de pause');
select tests.clear_authentication();
update kairo.community_modules set enabled = true where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'streak';

-- ---------------------------------------------------------------------------
-- 3. La pause pour un voyage
-- ---------------------------------------------------------------------------
create temporary table lot25_jour as select (now() at time zone 'America/Toronto')::date as aujourdhui;
grant select on lot25_jour to authenticated;
select tests.lot25_login('serie-fidele@test.local');
select throws_ok($$ select public.pause_my_streak('0c000000-0000-4000-8000-000000000003', (select aujourdhui from lot25_jour) - 1) $$,
  '23514', null, 'une pause dans le passé : refusée');
select throws_ok($$ select public.pause_my_streak('0c000000-0000-4000-8000-000000000003', (select aujourdhui from lot25_jour) + 28) $$,
  '23514', null, 'plus que la pause maximale (4 semaines) : refusée');
select lives_ok($$ select public.pause_my_streak('0c000000-0000-4000-8000-000000000003', (select aujourdhui from lot25_jour) + 27) $$,
  'quatre semaines, aujourd''hui compris : acceptée');
select is((select pause_until from public.my_streak('0c000000-0000-4000-8000-000000000003')),
  (select aujourdhui + 27 from lot25_jour), 'la série est en pause jusqu''au jour choisi');
select throws_ok($$ select public.pause_my_streak('0c000000-0000-4000-8000-000000000003', (select aujourdhui from lot25_jour) + 3) $$,
  '23505', null, 'une deuxième pause : refusée');
select is((select count(*)::integer from public.streak_pauses), 1, 'la personne lit sa pause');
select throws_ok($$ insert into public.streak_pauses (community_id, church_id, person_id, starts_on, ends_on)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
          'ad000011-0000-4000-8000-000000000001', current_date - 30, current_date) $$,
  '42501', null, 'aucune écriture directe (pas de pause rétroactive)');
select tests.clear_authentication();

select tests.lot25_login('agenda-fidele@test.local');
select is((select count(*)::integer from public.streak_pauses), 0, 'une autre personne ne lit pas cette pause');
select tests.clear_authentication();

select tests.lot25_login('pasteur@test.local', 'aal2');
select is((select count(*)::integer from public.streak_pauses where person_id = 'ad000011-0000-4000-8000-000000000001'), 0,
  'ni le pasteur : la série est privée');
select tests.clear_authentication();

select tests.lot25_login('serie-fidele@test.local');
select lives_ok($$ select public.resume_my_streak('0c000000-0000-4000-8000-000000000003') $$, 'reprendre');
select is((select pause_until from public.my_streak('0c000000-0000-4000-8000-000000000003')), null, 'plus de pause en cours');
select tests.clear_authentication();
select is((select count(*)::integer from public.streak_pauses where person_id = 'ad000011-0000-4000-8000-000000000001'
  and archived_at is not null), 1, 'une pause commencée aujourd''hui est archivée, pas effacée');

update public.church_settings set streak = '{"excused_keeps": false}' where church_id = '0c000000-0000-4000-8000-000000000003';
select tests.lot25_login('serie-fidele@test.local');
select throws_ok($$ select public.pause_my_streak('0c000000-0000-4000-8000-000000000003', (select aujourdhui from lot25_jour) + 3) $$,
  '23514', null, 'pauses fermées par l''église : refusée');
select tests.clear_authentication();
update public.church_settings set streak = '{}' where church_id = '0c000000-0000-4000-8000-000000000003';

select throws_ok($$ update public.church_settings set streak = '{"scope": "dons"}' where church_id = '0c000000-0000-4000-8000-000000000003' $$,
  '23514', null, 'réglage de la série : valeur hors liste refusée');
select throws_ok($$ update public.church_settings set streak = '{"classement": true}' where church_id = '0c000000-0000-4000-8000-000000000003' $$,
  '23514', null, 'réglage de la série : clé inconnue refusée');
select throws_ok($$ update public.church_settings set streak = '{"max_pause_weeks": 52}' where church_id = '0c000000-0000-4000-8000-000000000003' $$,
  '23514', null, 'pause maximale : 2, 4 ou 8 semaines');

-- ---------------------------------------------------------------------------
-- 4. La carte de membre
-- ---------------------------------------------------------------------------
select tests.lot25_login('serie-fidele@test.local');
select results_eq($$ select first_name, last_name, status::text, tribe_name, church_name
  from public.my_member_card('0c000000-0000-4000-8000-000000000003') $$,
  $$ values ('Lumière', 'Test', 'assembly', 'Tribu Nord (fictive)', 'Vases d''honneur Montréal') $$, 'ma carte de membre');
select is_empty($$ select * from public.my_member_card('0c000000-0000-4000-8000-000000000001') $$,
  'pas de carte dans une église dont on n''est pas membre');
select tests.clear_authentication();
select tests.lot25_login('fidele-test@test.local');
select is_empty($$ select * from public.my_member_card('0c000000-0000-4000-8000-000000000003') $$,
  'une autre communauté ne lit aucune carte');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 5. Les badges (tables seulement) : aucune condition liée aux dons, lecture privée
-- ---------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.badge_rules'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.badge_awards'::regclass), 'RLS : badges');
select throws_ok($$ insert into public.badge_rules (community_id, church_id, name, icon, condition_type, threshold)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Généreux', 'heart', 'donations', 10) $$,
  '23514', null, 'une condition liée aux dons : refusée par la base');
select throws_ok($$ insert into public.badge_rules (community_id, church_id, name, icon, condition_type, threshold, manual)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Mixte', 'award', 'streak', 4, true) $$,
  '23514', null, 'remis en personne ET automatique : refusé');
select throws_ok($$ insert into public.badge_rules (community_id, church_id, name, icon, condition_type)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Sans seuil', 'lamp', 'streak') $$,
  '23514', null, 'une condition comptée sans seuil : refusée');
insert into public.badge_rules (id, community_id, church_id, name, icon, message, condition_type, threshold) values
  ('b0000025-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'Lampe allumée', 'lamp', 'Quatre semaines de suite.', 'streak', 4);
insert into public.badge_rules (id, community_id, church_id, name, icon, manual) values
  ('b0000025-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'Baptisé', 'award', true);
insert into public.badge_awards (community_id, church_id, badge_rule_id, person_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'b0000025-0000-4000-8000-000000000001',
   'ad000011-0000-4000-8000-000000000001'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'b0000025-0000-4000-8000-000000000001',
   'ad00000f-0000-4000-8000-000000000001');

select tests.lot25_login('serie-fidele@test.local');
select is((select count(*)::integer from public.badge_rules), 2, 'un membre lit les badges de son église');
select results_eq($$ select person_id from public.badge_awards $$,
  $$ values ('ad000011-0000-4000-8000-000000000001'::uuid) $$, 'et seulement SES badges obtenus (aucun classement)');
select throws_ok($$ insert into public.badge_awards (community_id, church_id, badge_rule_id, person_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'b0000025-0000-4000-8000-000000000002',
   'ad000011-0000-4000-8000-000000000001') $$, '42501', null, 'personne ne se donne un badge');
select tests.clear_authentication();
select tests.lot25_login('fidele-test@test.local');
select is((select count(*)::integer from public.badge_rules), 0, 'une autre communauté ne lit pas ces badges');
select tests.clear_authentication();
select ok(exists (select 1 from public.audit_log where table_name = 'badge_awards'), 'audit_log : badges journalisés');

-- ---------------------------------------------------------------------------
-- 6. Fiche supprimée (Loi 25) : pauses et badges effacés
-- ---------------------------------------------------------------------------
update public.persons set anonymized_at = now() where id = 'ad000011-0000-4000-8000-000000000001';
select is((select count(*)::integer from public.streak_pauses where person_id = 'ad000011-0000-4000-8000-000000000001')
  + (select count(*)::integer from public.badge_awards where person_id = 'ad000011-0000-4000-8000-000000000001'), 0,
  'fiche supprimée : ses pauses et ses badges sont effacés');

select * from finish();
rollback;
