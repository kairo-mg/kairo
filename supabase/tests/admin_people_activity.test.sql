-- Lot D3 · admin_people_activity : les colonnes « Dernière présence » et « Suivi » de la liste des fidèles, en un appel.
-- Autorisé : le pasteur lit la dernière présence de ses fidèles et l'état du suivi, le même que follow_up_list.
-- Refusé ou vide : l'accueil n'a pas l'état du suivi (la liste n'échoue pas) ; un fidèle ne voit que ce que la RLS
-- des appartenances lui laisse lire (la sienne, son foyer) ;
-- une autre communauté, une session révoquée : rien ; anon : refusé. Données de Montréal (0c…03) comme
-- admin_dashboard.test.sql : Lumière (ae000011…01) présente les 2, 9 et 16 juin 2030 ; Espérance (ae000012…01) le 9 et
-- le 19 juin. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(13);

create temporary table pa_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on pa_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from pa_sessions;
create function tests.pa_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.pa_sessions where email = p_email)))::text, true);
end;
$$;

insert into public.service_types (id, community_id, church_id, name) values
  ('a7000040-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Culte (liste)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('a7100040-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000040-0000-4000-8000-00000000000a', 'Culte (liste)', '2030-06-02 10:00', 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
select ('a7200040-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       'a7100040-0000-4000-8000-00000000000a', 'a7000040-0000-4000-8000-00000000000a', 'Culte (liste)',
       d at time zone 'America/Toronto', (d + interval '1 hour') at time zone 'America/Toronto', d at time zone 'America/Toronto',
       'church', 'Salle'
from (values ('1', timestamp '2030-06-02 10:00'), ('2', timestamp '2030-06-09 10:00'), ('3', timestamp '2030-06-16 10:00'),
             ('4', timestamp '2030-06-19 19:00')) as v (n, d);
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       ('a7200040-0000-4000-8000-00000000000' || n)::uuid, p::uuid, 'manual', false
from (values ('1', 'ad000011-0000-4000-8000-000000000001'), ('2', 'ad000011-0000-4000-8000-000000000001'),
             ('3', 'ad000011-0000-4000-8000-000000000001'), ('2', 'ad000012-0000-4000-8000-000000000001'),
             ('4', 'ad000012-0000-4000-8000-000000000001')) as x (n, p);
-- Une présence archivée ne compte pas
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor, archived_at) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'a7200040-0000-4000-8000-000000000004',
   'ad000011-0000-4000-8000-000000000001', 'manual', false, now());

-- ---------------------------------------------------------------------------
-- 1. Autorisé : le pasteur de Montréal
-- ---------------------------------------------------------------------------
select tests.pa_login('tableau-pasteur@test.local');
select is((select last_seen_at from public.admin_people_activity('0c000000-0000-4000-8000-000000000003')
           where membership_id = 'ae000011-0000-4000-8000-000000000001'),
  timestamptz '2030-06-16 10:00 America/Toronto', 'pasteur : la dernière présence (une présence archivée ne compte pas)');
select is((select last_seen_at from public.admin_people_activity('0c000000-0000-4000-8000-000000000003')
           where membership_id = 'ae000012-0000-4000-8000-000000000001'),
  timestamptz '2030-06-19 19:00 America/Toronto', '... la plus récente, tous cultes confondus');
select ok((select count(*) > 0 from public.admin_people_activity('0c000000-0000-4000-8000-000000000003') where last_seen_at is null),
  '... jamais venu : vide');
select is((select count(*) from public.admin_people_activity('0c000000-0000-4000-8000-000000000003')),
  (select count(*) from public.memberships where church_id = '0c000000-0000-4000-8000-000000000003'),
  '... une ligne par appartenance qu''il peut lire');
select is((select coalesce(jsonb_object_agg(membership_id, follow_up), '{}') from public.admin_people_activity('0c000000-0000-4000-8000-000000000003')
           where follow_up is not null),
  (select coalesce(jsonb_object_agg(membership_id, state), '{}') from public.follow_up_list('0c000000-0000-4000-8000-000000000003')),
  '... l''état du suivi : exactement celui de follow_up_list');

-- ---------------------------------------------------------------------------
-- 2. Refusé ou vide
-- ---------------------------------------------------------------------------
select tests.pa_login('accueil@test.local');
select lives_ok($$ select * from public.admin_people_activity('0c000000-0000-4000-8000-000000000001') $$,
  'accueil : la liste ne tombe pas en erreur');
select is((select count(*) from public.admin_people_activity('0c000000-0000-4000-8000-000000000001') where follow_up is not null),
  0::bigint, '... mais aucun état de suivi (réservé au pasteur et au responsable de tribu)');

select tests.pa_login('fidele@test.local');
select is((select count(*) from public.admin_people_activity('0c000000-0000-4000-8000-000000000001')),
  (select count(*) from public.memberships where church_id = '0c000000-0000-4000-8000-000000000001'),
  'un fidèle : seulement les appartenances que la RLS lui laisse lire (la sienne, son foyer)');

select tests.pa_login('superadmin-test@test.local');
select is((select count(*) from public.admin_people_activity('0c000000-0000-4000-8000-000000000003')), 0::bigint,
  'une autre communauté : rien');

select tests.pa_login('tableau-pasteur@test.local');
reset role;
delete from auth.sessions where id = (select session_id from pa_sessions where email = 'tableau-pasteur@test.local');
select tests.pa_login('tableau-pasteur@test.local');
select is((select count(*) from public.admin_people_activity('0c000000-0000-4000-8000-000000000003')), 0::bigint,
  'session révoquée : rien');
select tests.clear_authentication();

set local role anon;
select throws_ok($$ select * from public.admin_people_activity('0c000000-0000-4000-8000-000000000003') $$, '42501', null, 'anon : refusé');
reset role;

-- ---------------------------------------------------------------------------
-- 3. Droits
-- ---------------------------------------------------------------------------
select is((select prosecdef from pg_proc where oid = 'public.admin_people_activity(uuid)'::regprocedure), false,
  'SECURITY INVOKER : aucun droit nouveau');
select is(has_function_privilege('service_role', 'public.admin_people_activity(uuid)', 'execute'), false,
  'service_role sans droit');

select * from finish();
rollback;
