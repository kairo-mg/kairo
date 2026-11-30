-- Lot E1 · my_app_member_card : « Ma carte » dans l'application. Autorisé : la personne connectée, pour SA
-- appartenance active ; le jeton pointe à l'accueil comme une carte imprimée. Une nouvelle carte de l'application
-- révoque la précédente, pas la carte imprimée (et inversement). Refusé : sans session active, sans appartenance dans
-- cette église, anon ; aucune lecture directe des empreintes. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(16);

create temporary table ac_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on ac_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from ac_sessions;
create function tests.ac_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.ac_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table ac_jetons (nom text primary key, jeton text);
grant select, insert, update on ac_jetons to authenticated;

-- Un culte de Saint-Hyacinthe en cours, pour pointer avec la carte
insert into public.service_types (id, community_id, church_id, name) values
  ('a7000050-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Culte (carte)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('a7100050-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a7000050-0000-4000-8000-00000000000a', 'Culte (carte)', '2030-06-02 10:00', 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
values ('a7200050-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
        'a7100050-0000-4000-8000-00000000000a', 'a7000050-0000-4000-8000-00000000000a', 'Culte (carte)',
        now() - interval '10 minutes', now() + interval '50 minutes', now() - interval '10 minutes', 'church', 'Salle');

-- ---------------------------------------------------------------------------
-- 1. Autorisé : le fidèle obtient SA carte, qui pointe à l'accueil
-- ---------------------------------------------------------------------------
select tests.ac_login('fidele@test.local');
insert into ac_jetons values ('app1', public.my_app_member_card('0c000000-0000-4000-8000-000000000001'));
select ok((select jeton ~ '^[A-Za-z0-9_-]{43}$' from ac_jetons where nom = 'app1'), 'fidèle : un jeton de 256 bits');
reset role;
select is((select count(*)::int from public.member_cards c where c.membership_id = 'ae000000-0000-4000-8000-000000000009'
           and c.kind = 'app' and c.revoked_at is null), 1, '... une carte « app » active, la sienne');
select ok(exists(select 1 from public.audit_log where table_name = 'member_cards' and masked), '... journalisée, empreinte masquée');

select tests.ac_login('accueil@test.local');
select lives_ok($$ select public.record_member_card_attendance('0c000000-0000-4000-8000-000000000001',
  'a7200050-0000-4000-8000-000000000001', (select jeton from ac_jetons where nom = 'app1')) $$,
  'accueil : la carte de l''application pointe la présence');
reset role;
select ok(exists(select 1 from public.attendances where service_id = 'a7200050-0000-4000-8000-000000000001'
  and person_id = 'ad000000-0000-4000-8000-000000000009'), '... de cette personne-là');

-- ---------------------------------------------------------------------------
-- 2. Une carte imprimée et une carte de l'application coexistent ; chacune remplace seulement la sienne
-- ---------------------------------------------------------------------------
select tests.ac_login('accueil@test.local');
insert into ac_jetons values ('imprimee', public.issue_member_card('ae000000-0000-4000-8000-000000000009'));
reset role;
select is((select count(*)::int from public.member_cards where membership_id = 'ae000000-0000-4000-8000-000000000009'
           and revoked_at is null), 2, 'carte imprimée émise : la carte de l''application reste valable');
select tests.ac_login('fidele@test.local');
insert into ac_jetons values ('app2', public.my_app_member_card('0c000000-0000-4000-8000-000000000001'));
reset role;
select is((select count(*)::int from public.member_cards where membership_id = 'ae000000-0000-4000-8000-000000000009'
           and kind = 'app' and revoked_at is null), 1, 'nouvelle carte de l''application : une seule active');
select ok((select revoked_at is null from public.member_cards where membership_id = 'ae000000-0000-4000-8000-000000000009'
           and kind = 'printed' order by created_at desc limit 1), '... la carte imprimée reste valable');
select tests.ac_login('accueil@test.local');
select throws_ok($$ select public.record_member_card_attendance('0c000000-0000-4000-8000-000000000001',
  'a7200050-0000-4000-8000-000000000001', (select jeton from ac_jetons where nom = 'app1')) $$, '23514', null,
  'l''ancienne carte de l''application ne pointe plus (téléphone perdu)');

-- ---------------------------------------------------------------------------
-- 3. Refusé
-- ---------------------------------------------------------------------------
select tests.ac_login('fidele@test.local');
select throws_ok($$ select public.my_app_member_card('0c000000-0000-4000-8000-000000000003') $$, '42501', null,
  'une église où la personne n''a pas d''appartenance : refusé');
select throws_ok($$ select * from public.member_cards $$, '42501', null, 'empreintes illisibles directement');
select tests.ac_login('superadmin-test@test.local');
select throws_ok($$ select public.my_app_member_card('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'une autre communauté : refusé');
reset role;
delete from auth.sessions where id = (select session_id from ac_sessions where email = 'fidele@test.local');
select tests.ac_login('fidele@test.local');
select throws_ok($$ select public.my_app_member_card('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'session révoquée : refusé');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.my_app_member_card('0c000000-0000-4000-8000-000000000001') $$, '42501', null, 'anon : refusé');
reset role;
select is(has_function_privilege('service_role', 'public.my_app_member_card(uuid)', 'execute'), false, 'service_role sans droit');
select is((select proconfig from pg_proc where oid = 'public.my_app_member_card(uuid)'::regprocedure), array['search_path=""'],
  'search_path vide');

select * from finish();
rollback;
