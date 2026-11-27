-- Lot D2b · my_church_groups et fidele_eglise (nouvelle version) : la carte « Ma tribu » et le résumé des départements
-- de « Mon église ». Autorisé : la personne connectée, pour SON église et SA tribu, le responsable en « Prénom N. » et
-- des NOMBRES. Refusé : sans session active, anon, une autre communauté ; jamais le nom complet ni les coordonnées ;
-- les fonctions internes ne sont pas appelables. Comptes (seed.sql) : fidele@ (dans « Tribu 1 », dont tribu@ est
-- responsable ; departement@ responsable de « Chantres (fictif) »), superadmin-test@ (autre communauté).
-- Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(20);

create temporary table cg_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on cg_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from cg_sessions;
create function tests.cg_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.cg_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table cg_c as select
  '0a000000-0000-4000-8000-000000000001'::uuid as vdh,
  '0c000000-0000-4000-8000-000000000001'::uuid as sh,
  'd1000000-0000-4000-8000-000000000001'::uuid as tribu1,
  'df000000-0000-4000-8000-000000000001'::uuid as chantres;
grant select on cg_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Autorisé : le fidèle voit SA tribu, son responsable en « Prénom N. », des nombres
-- ---------------------------------------------------------------------------
select tests.cg_login('fidele@test.local');
create temporary table cg_r as select public.fidele_eglise((select vdh from cg_c)) as r;
grant select on cg_r to authenticated;
select is((select r -> 'tribe' ->> 'id' from cg_r), 'd1000000-0000-4000-8000-000000000001', 'fidèle : sa tribu');
select is((select r -> 'tribe' ->> 'name' from cg_r), 'Tribu 1', '... son nom');
select is((select r -> 'tribe' ->> 'leader' from cg_r), 'Tribu T.', '... son responsable en « Prénom N. »');
select is((select (r -> 'tribe' ->> 'members')::int from cg_r), 2, '... son nombre de membres actifs');
select is((select d ->> 'leader' from cg_r, jsonb_array_elements(r -> 'departments') d where d ->> 'id' = 'df000000-0000-4000-8000-000000000001'),
  'Département T.', 'département : son responsable en « Prénom N. »');
select is((select (d ->> 'members')::int from cg_r, jsonb_array_elements(r -> 'departments') d where d ->> 'id' = 'df000000-0000-4000-8000-000000000001'),
  0, '... son nombre de membres');
select is((select d ->> 'leader' from cg_r, jsonb_array_elements(r -> 'departments') d where d ->> 'id' = 'df000000-0000-4000-8000-000000000002'),
  null, 'un département sans responsable : rien');
select is((select jsonb_array_length(r -> 'departments') from cg_r), 3, 'les trois départements, comme avant');
select ok((select d ? 'status' and d ? 'name' from cg_r, jsonb_array_elements(r -> 'departments') d limit 1),
  '... avec leur nom et le statut de SES adhésions, comme avant');

-- Jamais le nom complet, un courriel ou un téléphone
select ok((select r::text not like '%@test.local%' and r::text not like '%"Test"%' from cg_r),
  'aucun courriel, aucun nom de famille complet dans la réponse');

-- Un responsable dont le rôle est retiré n'apparaît plus
reset role;
update public.member_roles set archived_at = now()
  where role = 'tribe_leader' and scope_id = 'd1000000-0000-4000-8000-000000000001' and archived_at is null;
select tests.cg_login('fidele@test.local');
select is((select public.fidele_eglise((select vdh from cg_c)) -> 'tribe' ->> 'leader'), null,
  'rôle de responsable retiré : plus de nom');

-- ---------------------------------------------------------------------------
-- 2. Refusé : sans session active, anon, une autre communauté
-- ---------------------------------------------------------------------------
reset role;
delete from auth.sessions where id = (select session_id from cg_sessions where email = 'fidele@test.local');
select tests.cg_login('fidele@test.local');
select is(public.my_church_groups((select vdh from cg_c)), null, 'session révoquée : rien');
select is(public.fidele_eglise((select vdh from cg_c)), null, '... fidele_eglise non plus');

select tests.cg_login('superadmin-test@test.local');
select is(public.my_church_groups((select vdh from cg_c)), null, 'une autre communauté : rien');
select tests.clear_authentication();

set local role anon;
select throws_ok($$ select public.my_church_groups('0a000000-0000-4000-8000-000000000001') $$, '42501', null, 'anon : refusé');
reset role;

-- ---------------------------------------------------------------------------
-- 3. Droits : les fonctions internes ne sont appelables par personne ; service_role sans droit
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'private.group_leader_label(uuid, public.app_role, text, uuid)', 'execute'),
  false, 'group_leader_label : pas appelable directement');
select is(has_function_privilege('authenticated', 'private.group_member_count(uuid, text, uuid)', 'execute'),
  false, 'group_member_count : pas appelable directement');
select is(has_function_privilege('service_role', 'public.my_church_groups(uuid)', 'execute'), false,
  'my_church_groups : service_role sans droit');
select is((select prosecdef from pg_proc where oid = 'public.fidele_eglise(uuid)'::regprocedure), false,
  'fidele_eglise reste SECURITY INVOKER');
select is((select proconfig from pg_proc where oid = 'public.my_church_groups(uuid)'::regprocedure), array['search_path=""'],
  'my_church_groups : search_path vide');

select * from finish();
rollback;
