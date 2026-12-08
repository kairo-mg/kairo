-- Lot E5 · visited_church : le fidèle qui vient de passer dans une autre église voit sa ville et ses prochains
-- programmes ouverts à tous ; sans présence récente, refusé ; jamais un programme réservé à un groupe. Tout est annulé.
-- Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(7);

create temporary table vc_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on vc_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from vc_sessions;
create function tests.vc_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.vc_sessions where email = p_email)))::text, true);
end;
$$;

-- À Montréal (0c…03) : un culte passé (le passage), un programme à venir pour toute l'église, un pour une tribu
insert into public.service_types (id, community_id, church_id, name) values
  ('a7000060-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Visite (fictive)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('a7100060-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000060-0000-4000-8000-000000000001', 'Visite (fictive)', '2030-06-02 10:00', 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, audience_id, location) values
  ('a7200060-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7100060-0000-4000-8000-000000000001', 'a7000060-0000-4000-8000-000000000001', 'Culte du passage (fictif)',
   now() - interval '30 minutes', now() + interval '30 minutes', now() - interval '30 minutes', 'church', null, 'Salle'),
  ('a7200060-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7100060-0000-4000-8000-000000000001', 'a7000060-0000-4000-8000-000000000001', 'Veillée ouverte (fictive)',
   now() + interval '3 days', now() + interval '3 days 1 hour', now() + interval '3 days', 'church', null, 'Salle'),
  ('a7200060-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7100060-0000-4000-8000-000000000001', 'a7000060-0000-4000-8000-000000000001', 'Réunion de tribu (fictive)',
   now() + interval '2 days', now() + interval '2 days 1 hour', now() + interval '2 days', 'tribe',
   'd1000011-0000-4000-8000-000000000001', 'Salle');

-- Sans passage récent : refusé
select tests.vc_login('fidele@test.local');
select throws_ok($$ select public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') $$, '42501', null,
  'sans présence récente dans cette église : refusé');

-- fidele@ (Saint-Hyacinthe) passe à Montréal comme visiteur
reset role;
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
          'a7200060-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000009', 'qr_screen', true);
select tests.vc_login('fidele@test.local');
select is(public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') ->> 'name', 'Vases d''honneur Montréal',
  'après son passage : le nom de l''église');
select ok(public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') ->> 'city' is not null, '... sa ville');
select ok(exists(select 1 from jsonb_array_elements(public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') -> 'services') e
  where e ->> 'title' = 'Veillée ouverte (fictive)'), '... un programme ouvert à toute l''église');
select ok(not exists(select 1 from jsonb_array_elements(public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') -> 'services') e
  where e ->> 'title' = 'Réunion de tribu (fictive)'), '... jamais un programme réservé à un groupe');

-- Un autre fidèle, sans passage : refusé ; anon : refusé
select tests.vc_login('connexion@test.local');
select throws_ok($$ select public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') $$, '42501', null,
  'un autre fidèle, sans passage : refusé');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.visited_church('0a000000-0000-4000-8000-000000000001', 'montreal') $$, '42501', null, 'anon : refusé');
reset role;

select * from finish();
rollback;
