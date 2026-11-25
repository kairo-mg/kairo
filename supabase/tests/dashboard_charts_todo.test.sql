-- Lot 31 · Les séries des graphiques (V07-06) et « À faire cette semaine » (V07-10), calculées à la main sur les
-- données fictives du lot 30 (juin 2030, Montréal), plus un culte et un don en juin 2029 pour la comparaison avec
-- l'an passé. Date fixe : jeudi 20 juin 2030, midi. Tout est annulé. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(19);

create temporary table lot30_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot30_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot30_sessions;
create function tests.lot30_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot30_sessions where email = p_email)))::text, true);
end;
$$;

-- Montréal (0c…03). Deux types : le culte du dimanche (A) et la prière du mercredi (B), en juin 2030.
-- P1 = Lumière (serie-fidele, Tribu Nord), P2 = Agenda (agenda-fidele), P3 = Espérance (moi-fidele, Tribu Nord).
--   dim. 2 juin  (A) : P1, P2        → 2
--   dim. 9 juin  (A) : P1, P2, P3    → 3
--   dim. 16 juin (A) : P1            → 1
--   mer. 19 juin (B) : P2, P3 (P3 visiteur) → 2, dont 1 visiteur
-- Calculs à la main (juin, au 20 juin) : dernier culte = prière (2, 1 visiteur) ; moyenne des 4 derniers = (2+1+3+2)/4 = 2 ;
-- moyenne de la période = 2 ; mai : aucun culte. Type A : dernier = 16 juin (1), moyenne des 4 derniers = (1+3+2)/3 = 2.
-- Tribu Nord : 1, 2, 1, 1 → dernier 1, moyenne des 4 = 1,25 → 1.
insert into public.service_types (id, community_id, church_id, name) values
  ('a7000030-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Culte (tableau)'),
  ('a7000030-0000-4000-8000-00000000000b', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Prière (tableau)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('a7100030-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000030-0000-4000-8000-00000000000a', 'Culte (tableau)', '2030-06-02 10:00', 90, 'church', 'Salle'),
  ('a7100030-0000-4000-8000-00000000000b', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000030-0000-4000-8000-00000000000b', 'Prière (tableau)', '2030-06-19 19:00', 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
select ('a7200030-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       ('a7100030-0000-4000-8000-00000000000' || t)::uuid, ('a7000030-0000-4000-8000-00000000000' || t)::uuid, titre,
       d at time zone 'America/Toronto', (d + interval '1 hour') at time zone 'America/Toronto', d at time zone 'America/Toronto',
       'church', 'Salle'
from (values ('1', 'a', 'Culte (tableau)', timestamp '2030-06-02 10:00'), ('2', 'a', 'Culte (tableau)', timestamp '2030-06-09 10:00'),
             ('3', 'a', 'Culte (tableau)', timestamp '2030-06-16 10:00'), ('4', 'b', 'Prière (tableau)', timestamp '2030-06-19 19:00'))
  as v (n, t, titre, d);
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       ('a7200030-0000-4000-8000-00000000000' || n)::uuid, p::uuid, 'manual', v
from (values ('1', 'ad000011-0000-4000-8000-000000000001', false), ('1', 'ad00000f-0000-4000-8000-000000000001', false),
             ('2', 'ad000011-0000-4000-8000-000000000001', false), ('2', 'ad00000f-0000-4000-8000-000000000001', false),
             ('2', 'ad000012-0000-4000-8000-000000000001', false), ('3', 'ad000011-0000-4000-8000-000000000001', false),
             ('4', 'ad00000f-0000-4000-8000-000000000001', false), ('4', 'ad000012-0000-4000-8000-000000000001', true))
  as x (n, p, v);
-- Nouveaux venus : Agenda arrivé le 5 juin, Notification (nouveau venu) le 18 juin
update public.memberships set joined_at = timestamptz '2030-06-05 12:00 America/Toronto' where id = 'ae00000f-0000-4000-8000-000000000001';
update public.memberships set joined_at = timestamptz '2030-06-18 12:00 America/Toronto', status = 'newcomer' where id = 'ae000010-0000-4000-8000-000000000001';
-- Des dons en juin : quête 300,00 (Offrande) et un don nominatif 50,00 (Dîme)
insert into public.donations (community_id, church_id, category_id, payment_method_id, amount_cents, currency, donated_on, person_id, recorded_by) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000002',
   'd0d00013-0000-4000-8000-000000000001', 30000, 'CAD', '2030-06-16', null, 'ad000013-0000-4000-8000-000000000001'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000001',
   'd0d00013-0000-4000-8000-000000000001', 5000, 'CAD', '2030-06-16', 'ad000011-0000-4000-8000-000000000001', 'ad000013-0000-4000-8000-000000000001');
create temporary table lot30_c as select '0c000000-0000-4000-8000-000000000003'::uuid as eglise,
  timestamptz '2030-06-20 12:00 America/Toronto' as quand;
grant select on lot30_c to authenticated;

-- L'an passé : un culte le dimanche 10 juin 2029 (364 jours avant le 9 juin 2030), 1 présent ; un don de 100,00 en juin 2029
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
values ('a7200031-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
        'a7100030-0000-4000-8000-00000000000a', 'a7000030-0000-4000-8000-00000000000a', 'Culte (tableau)',
        timestamptz '2029-06-10 10:00 America/Toronto', timestamptz '2029-06-10 11:00 America/Toronto',
        timestamptz '2029-06-10 10:00 America/Toronto', 'church', 'Salle');
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'a7200031-0000-4000-8000-000000000001',
        'ad000011-0000-4000-8000-000000000001', 'manual', false);
insert into public.donations (community_id, church_id, category_id, payment_method_id, amount_cents, currency, donated_on, person_id, recorded_by)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000002',
        'd0d00013-0000-4000-8000-000000000001', 10000, 'CAD', '2029-06-10', null, 'ad000013-0000-4000-8000-000000000001');
-- Une invitation d'administration expirée le 10 juin 2030, jamais utilisée
insert into public.invitations (community_id, church_id, email, first_name, last_name, role, scope_type, token_hash, expires_at,
  invited_by_person_id, created_at)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'invite-expiree@exemple.test', 'Invité',
        'Expiré', 'welcome', 'church', repeat('a', 64), timestamptz '2030-06-10 12:00 America/Toronto',
        'ad000015-0000-4000-8000-000000000001', timestamptz '2030-06-08 12:00 America/Toronto');

-- ---------------------------------------------------------------------------
-- 1. Les présences par semaine (V07-06)
-- ---------------------------------------------------------------------------
select tests.lot30_login('tableau-pasteur@test.local');
select is((select count(*)::integer from public.dashboard_weekly_presence((select eglise from lot30_c), null, null, (select quand from lot30_c))),
  12, '12 semaines');
select results_eq($$ select week_end, average, services, last_year_average from public.dashboard_weekly_presence((select eglise from lot30_c),
  null, null, (select quand from lot30_c)) where week_end >= date '2030-06-02' $$,
  $$ values (date '2030-06-02', 2, 1, null::integer), (date '2030-06-09', 3, 1, 1), (date '2030-06-16', 1, 1, null::integer),
            (date '2030-06-23', 2, 1, null::integer) $$,
  'moyenne par culte de chaque semaine (lundi-dimanche), et la même semaine un an plus tôt');
select results_eq($$ select week_end, average, services from public.dashboard_weekly_presence((select eglise from lot30_c), null,
  'a7000030-0000-4000-8000-00000000000a', (select quand from lot30_c)) where week_end = date '2030-06-23' $$,
  $$ values (date '2030-06-23', null::integer, 0) $$, 'type « culte du dimanche » : la semaine de la prière seule est vide');
select results_eq($$ select average from public.dashboard_weekly_presence((select eglise from lot30_c), 'd1000011-0000-4000-8000-000000000001',
  null, (select quand from lot30_c)) where week_end = date '2030-06-09' $$, $$ values (2) $$, 'tribu Nord : P1 et P3 le 9 juin');
select throws_ok($$ select * from public.dashboard_weekly_presence((select eglise from lot30_c), 'd1000000-0000-4000-8000-000000000001') $$,
  '23514', null, 'une tribu d''une autre église : refusée');

-- ---------------------------------------------------------------------------
-- 2. Les 12 derniers mois (V07-06)
-- ---------------------------------------------------------------------------
select is((select count(*)::integer from public.dashboard_monthly((select eglise from lot30_c), null, (select quand from lot30_c))), 12, '12 mois');
select results_eq($$ select month, newcomers, last_year_newcomers, donations_cents, last_year_donations_cents, currency
  from public.dashboard_monthly((select eglise from lot30_c), null, (select quand from lot30_c)) where month = date '2030-06-01' $$,
  $$ values (date '2030-06-01', 2, 0, 35000::bigint, 10000::bigint, 'CAD') $$,
  'juin 2030 : 2 arrivées, 350,00 $ de dons ; juin 2029 : 100,00 $');
select results_eq($$ select newcomers from public.dashboard_monthly((select eglise from lot30_c), 'd1000011-0000-4000-8000-000000000001',
  (select quand from lot30_c)) where month = date '2030-06-01' $$, $$ values (0) $$, 'tribu Nord : aucune arrivée en juin');
select ok(pg_get_function_result('public.dashboard_monthly(uuid,uuid,timestamptz)'::regprocedure) || pg_get_function_result(
  'public.dashboard_weekly_presence(uuid,uuid,uuid,timestamptz)'::regprocedure) || pg_get_function_result('public.dashboard_todo(uuid,timestamptz)'::regprocedure)
  !~ '(first_name|last_name|email|phone|birth|person)', 'aucune colonne personnelle');

-- ---------------------------------------------------------------------------
-- 3. À faire cette semaine (V07-10)
-- ---------------------------------------------------------------------------
select results_eq($$ select to_welcome, expired_invitations from public.dashboard_todo((select eglise from lot30_c), (select quand from lot30_c)) $$,
  $$ values (2, null::integer) $$, 'le pasteur : 2 à accueillir (un visiteur, un nouveau venu), pas les invitations (super admin)');
select is((select to_call from public.dashboard_todo((select eglise from lot30_c), (select quand from lot30_c))),
  (select count(*)::integer from public.follow_up_list((select eglise from lot30_c)) where state = 'to_call'),
  'à appeler : le même compte que l''écran du suivi');
select is((select total from public.dashboard_todo((select eglise from lot30_c), (select quand from lot30_c))),
  (select coalesce(to_call, 0) + to_welcome from public.dashboard_todo((select eglise from lot30_c), (select quand from lot30_c))),
  'le total du menu : la somme');
select tests.clear_authentication();
select tests.lot30_login('multi@test.local');
select results_eq($$ select to_welcome, expired_invitations from public.dashboard_todo((select eglise from lot30_c), (select quand from lot30_c)) $$,
  $$ values (2, 1) $$, 'le super admin : aussi l''invitation expirée');
select is((select expired_invitations from public.dashboard_todo((select eglise from lot30_c), timestamptz '2030-07-20 12:00 America/Toronto')),
  0, 'expirée depuis plus de 30 jours : plus à faire');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Les droits
-- ---------------------------------------------------------------------------
select tests.lot30_login('dons-tresorier@test.local');
select throws_ok($$ select * from public.dashboard_weekly_presence((select eglise from lot30_c)) $$, '42501', null, 'le trésorier : pas de séries');
select throws_ok($$ select * from public.dashboard_todo((select eglise from lot30_c)) $$, '42501', null, '... ni « À faire »');
select tests.clear_authentication();
select tests.lot30_login('serie-fidele@test.local', 'aal1');
select throws_ok($$ select * from public.dashboard_monthly((select eglise from lot30_c)) $$, '42501', null, 'un fidèle : refusé');
select tests.clear_authentication();
select tests.lot30_login('pasteur@test.local');
select throws_ok($$ select * from public.dashboard_todo((select eglise from lot30_c)) $$, '42501', null, 'le pasteur d''une autre église : refusé');
select tests.clear_authentication();

-- Module Dons inactif : les mois restent, sans montants
update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'donations';
select tests.lot30_login('tableau-pasteur@test.local');
select results_eq($$ select donations_cents, currency from public.dashboard_monthly((select eglise from lot30_c), null, (select quand from lot30_c))
  where month = date '2030-06-01' $$, $$ values (null::bigint, null::text) $$, 'module Dons inactif : aucun montant');
select tests.clear_authentication();

select * from finish();
rollback;
