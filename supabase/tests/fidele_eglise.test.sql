-- Lot P2 (suite) · fidele_eglise : l'écran « Mon église » de l'espace fidèle en un appel. Autorisé, refusé, isolation
-- entre personnes, entre églises et entre communautés. Comptes (seed.sql) : accueil-fidele@ (« Lecteur »,
-- Saint-Hyacinthe 0c…01, église d'origine, appartenance ae000003…01), fidele-test@ (Église test, autre communauté).
-- Départements fictifs de Saint-Hyacinthe (seed) : Chantres df…01, Communication df…02, Assainissement df…03.
-- Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(12);

create temporary table fe_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on fe_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from fe_sessions;
create function tests.fe_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.fe_sessions where email = p_email)))::text, true);
end;
$$;

-- Lecteur : en attente aux Chantres, membre active de Communication. Une AUTRE personne de l'église (ae000000…01) est
-- membre active d'Assainissement : Lecteur ne doit jamais y voir « Membre ».
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000003-0000-4000-8000-000000000001',
   'department', 'df000000-0000-4000-8000-000000000001', 'pending'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000003-0000-4000-8000-000000000001',
   'department', 'df000000-0000-4000-8000-000000000002', 'active'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000001',
   'department', 'df000000-0000-4000-8000-000000000003', 'active');

-- Autorisé
select tests.fe_login('accueil-fidele@test.local');
create temporary table fe as select public.fidele_eglise('0a000000-0000-4000-8000-000000000001') as a;
grant select on fe to authenticated;
select is((select a ->> 'church_id' from fe), '0c000000-0000-4000-8000-000000000001', 'SON église d''origine');
select is(
  (select array_agg(x ->> 'name' order by o) from fe, jsonb_array_elements(a -> 'departments') with ordinality e(x, o)
   where x ->> 'id' like 'df000000-%'),
  array['Assainissement (fictif)', 'Chantres (fictif)', 'Communication (fictif)'],
  'les départements de son église, par nom');
select is(
  (select jsonb_object_agg(x ->> 'name', x -> 'status') from fe, jsonb_array_elements(a -> 'departments') x
   where x ->> 'id' like 'df000000-%'),
  '{"Chantres (fictif)": "pending", "Communication (fictif)": "active", "Assainissement (fictif)": null}'::jsonb,
  'SES statuts seulement : l''adhésion d''une autre personne ne paraît pas');

-- Un départ ne paraît plus comme une adhésion ; un département archivé disparaît
select tests.clear_authentication();
update public.group_members set status = 'left' where membership_id = 'ae000003-0000-4000-8000-000000000001'
  and group_id = 'df000000-0000-4000-8000-000000000002';
update public.departments set archived_at = now() where id = 'df000000-0000-4000-8000-000000000001';
select tests.fe_login('accueil-fidele@test.local');
select is(
  (select jsonb_object_agg(x ->> 'name', x -> 'status')
   from jsonb_array_elements(public.fidele_eglise('0a000000-0000-4000-8000-000000000001') -> 'departments') x
   where x ->> 'id' like 'df000000-%'),
  '{"Communication (fictif)": null, "Assainissement (fictif)": null}'::jsonb,
  'un départ redevient « pas membre » ; un département archivé disparaît');

-- Sans appartenance active : aucun département
select tests.clear_authentication();
update public.memberships set archived_at = now() where person_id = 'ad000003-0000-4000-8000-000000000001';
select tests.fe_login('accueil-fidele@test.local');
select is(public.fidele_eglise('0a000000-0000-4000-8000-000000000001'),
  '{"church_id": null, "departments": []}'::jsonb, 'sans appartenance : aucun département');

-- Isolation entre communautés
select is(public.fidele_eglise('0a000000-0000-4000-8000-000000000002'), null,
  'isolation : rien de l''Église test pour une personne de Vases d''honneur');
select tests.fe_login('fidele-test@test.local');
select is(public.fidele_eglise('0a000000-0000-4000-8000-000000000001'), null,
  'isolation : rien de Vases d''honneur pour une personne de l''Église test');
select is(
  (select count(*)::integer
   from jsonb_array_elements(public.fidele_eglise('0a000000-0000-4000-8000-000000000002') -> 'departments') x
   where x ->> 'id' like 'df000000-%'),
  0, 'isolation : aucun département de Vases d''honneur dans l''écran de l''Église test');

-- Refusé
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from fe_sessions where email = 'fidele-test@test.local');
select tests.fe_login('fidele-test@test.local');
select is(public.fidele_eglise('0a000000-0000-4000-8000-000000000002'), null,
  'refusé : une session révoquée ne rend rien');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.fidele_eglise('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is(has_function_privilege('service_role', 'public.fidele_eglise(uuid)', 'execute'), false,
  'GRANT explicite : authenticated seulement');
select is((select prosecdef from pg_proc where oid = 'public.fidele_eglise(uuid)'::regprocedure), false,
  'SECURITY INVOKER : aucun droit nouveau, la RLS de la personne s''applique');

select * from finish();
rollback;
