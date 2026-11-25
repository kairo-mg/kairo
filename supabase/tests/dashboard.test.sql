-- Lot 30 · Le tableau de bord (V07-05, V07-07, V07-08) : indicateurs calculés à la main sur des données fictives, à une
-- date fixe (jeudi 20 juin 2030, midi à Montréal) ; filtres ; droits ; aucune donnée personnelle. Tout est annulé.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(27);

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
-- Nouveaux venus : Agenda arrivé le 5 juin, Notification le 10 mai
update public.memberships set joined_at = timestamptz '2030-06-05 12:00 America/Toronto' where id = 'ae00000f-0000-4000-8000-000000000001';
update public.memberships set joined_at = timestamptz '2030-05-10 12:00 America/Toronto' where id = 'ae000010-0000-4000-8000-000000000001';
-- Des dons en juin : quête 300,00 (Offrande) et un don nominatif 50,00 (Dîme)
insert into public.donations (community_id, church_id, category_id, payment_method_id, amount_cents, currency, donated_on, person_id, recorded_by) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000002',
   'd0d00013-0000-4000-8000-000000000001', 30000, 'CAD', '2030-06-16', null, 'ad000013-0000-4000-8000-000000000001'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000001',
   'd0d00013-0000-4000-8000-000000000001', 5000, 'CAD', '2030-06-16', 'ad000011-0000-4000-8000-000000000001', 'ad000013-0000-4000-8000-000000000001');
create temporary table lot30_c as select '0c000000-0000-4000-8000-000000000003'::uuid as eglise,
  timestamptz '2030-06-20 12:00 America/Toronto' as quand;
grant select on lot30_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Les indicateurs, comparés aux calculs faits à la main
-- ---------------------------------------------------------------------------
select tests.lot30_login('tableau-pasteur@test.local');
select results_eq($$ select period_from, period_to, last_service_title, last_present, last_visitors, avg_last_4, period_avg, previous_avg
  from public.dashboard_kpis((select eglise from lot30_c), 'month', null, null, (select quand from lot30_c)) $$,
  $$ values (date '2030-06-01', date '2030-06-20', 'Prière (tableau)', 2, 1, 2, 2, null::integer) $$,
  'juin : dernier culte, visiteurs, moyenne des 4 derniers, moyenne de la période, mai sans culte');
select results_eq($$ select newcomers, previous_newcomers from public.dashboard_kpis((select eglise from lot30_c), 'month', null, null,
  (select quand from lot30_c)) $$, $$ values (1, 1) $$, 'nouveaux venus : 1 en juin, 1 en mai');
select results_eq($$ select donations_cents, donation_categories, currency from public.dashboard_kpis((select eglise from lot30_c),
  'month', null, null, (select quand from lot30_c)) $$, $$ values (35000::bigint, 2, 'CAD') $$,
  'dons de juin : 350,00 $ en 2 catégories (quête et nominatif additionnés, sans nom)');
select is((select donations_cents from public.dashboard_kpis((select eglise from lot30_c), 'month', null, null,
  timestamptz '2030-03-15 12:00 America/Toronto')), 0::bigint, 'aucun don en mars : 0, et non « rien »');
select is((select to_follow from public.dashboard_kpis((select eglise from lot30_c), 'month', null, null, (select quand from lot30_c))),
  (select count(*)::integer from public.follow_up_list((select eglise from lot30_c))), 'fidèles à suivre : le même compte que l''écran du suivi');

-- Les filtres (V07-07)
select results_eq($$ select last_service_title, last_present, avg_last_4 from public.dashboard_kpis((select eglise from lot30_c), 'month',
  null, 'a7000030-0000-4000-8000-00000000000a', (select quand from lot30_c)) $$,
  $$ values ('Culte (tableau)', 1, 2) $$, 'type « culte du dimanche » : le 16 juin, moyenne (1+3+2)/3');
select results_eq($$ select last_present, avg_last_4, last_visitors, newcomers from public.dashboard_kpis((select eglise from lot30_c), 'month',
  'd1000011-0000-4000-8000-000000000001', null, (select quand from lot30_c)) $$,
  $$ values (1, 1, 0, 0) $$, 'tribu Nord : les présences de ses membres seulement (1, 2, 1, 1), aucun nouveau venu');
select results_eq($$ select period_from, newcomers, previous_newcomers from public.dashboard_kpis((select eglise from lot30_c), 'quarter',
  null, null, (select quand from lot30_c)) $$, $$ values (date '2030-04-01', 2, 0) $$, 'trimestre : avril à juin, 2 nouveaux venus');
select results_eq($$ select period_from from public.dashboard_kpis((select eglise from lot30_c), 'year', null, null, (select quand from lot30_c)) $$,
  $$ values (date '2030-01-01') $$, 'année : depuis le 1er janvier');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c), 'semaine') $$, '23514', null, 'période inconnue : refusée');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c), 'month', 'd1000000-0000-4000-8000-000000000001') $$,
  '23514', null, 'une tribu d''une autre église : refusée');

-- La présence par tribu
select results_eq($$ select tribe_name, present, members from public.dashboard_tribes((select eglise from lot30_c), null, (select quand from lot30_c)) $$,
  $$ values ('Tribu Nord (fictive)', 1, 2) $$, 'tribu Nord au dernier culte : 1 présent sur 2 membres');
select results_eq($$ select present from public.dashboard_tribes((select eglise from lot30_c), 'a7000030-0000-4000-8000-00000000000a',
  (select quand from lot30_c)) $$, $$ values (1) $$, '... au dernier culte du dimanche : 1');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Aucune donnée personnelle (V07-08)
-- ---------------------------------------------------------------------------
select ok(pg_get_function_result('public.dashboard_kpis(uuid,text,uuid,uuid,timestamptz)'::regprocedure)
  !~ '(first_name|last_name|email|phone|birth|person)', 'indicateurs : aucune colonne personnelle');
select ok(pg_get_function_result('public.dashboard_tribes(uuid,uuid,timestamptz)'::regprocedure)
  !~ '(first_name|last_name|email|phone|birth|person)', 'tribus : aucune colonne personnelle');
select ok((select string_agg(attname, ',') from pg_attribute where attrelid = 'private.service_attendance_stats'::regclass and attnum > 0)
  !~ '(first_name|last_name|email|phone|birth|person)', 'la vue agrégée : des comptes seulement');
select ok(not has_table_privilege('authenticated', 'private.service_attendance_stats', 'select'), 'la vue agrégée n''est pas exposée');

-- ---------------------------------------------------------------------------
-- 3. Les droits : le pasteur et le super admin de l'église
-- ---------------------------------------------------------------------------
select tests.lot30_login('multi@test.local');
select lives_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, 'le super admin de Montréal : autorisé');
select tests.clear_authentication();
select tests.lot30_login('dons-tresorier@test.local');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null, 'le trésorier : refusé');
select throws_ok($$ select * from public.dashboard_tribes((select eglise from lot30_c)) $$, '42501', null, '... ni les tribus');
select tests.clear_authentication();
select tests.lot30_login('direct-media@test.local');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null, 'l''équipe média : refusée');
select tests.clear_authentication();
select tests.lot30_login('serie-fidele@test.local', 'aal1');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null, 'un fidèle : refusé');
select tests.clear_authentication();
select tests.lot30_login('tableau-pasteur@test.local', 'aal1');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null, 'sans double authentification : refusé');
select tests.clear_authentication();
select tests.lot30_login('pasteur@test.local');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null,
  'le pasteur d''une autre église de la communauté : refusé');
select tests.clear_authentication();
select tests.lot30_login('superadmin-test@test.local');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null, 'une autre communauté : refusée');
select tests.clear_authentication();

-- Module Dons inactif : le tableau reste, sans les dons ; module Présences inactif : pas de tableau
update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'donations';
select tests.lot30_login('tableau-pasteur@test.local');
select is((select donations_cents from public.dashboard_kpis((select eglise from lot30_c), 'month', null, null, (select quand from lot30_c))),
  null::bigint, 'module Dons inactif : aucun montant');
select tests.clear_authentication();
update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'streak';
update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'presences';
select tests.lot30_login('tableau-pasteur@test.local');
select throws_ok($$ select * from public.dashboard_kpis((select eglise from lot30_c)) $$, '42501', null, 'module Présences inactif : refusé');
select tests.clear_authentication();

select * from finish();
rollback;
