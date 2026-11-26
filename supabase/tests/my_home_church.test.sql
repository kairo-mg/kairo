-- Lot P2 · P2-01 · my_home_church : l'église de la personne connectée, en un appel. Autorisé, refusé, isolation entre
-- communautés. Comptes (seed.sql) : fidele@ (Vases d'honneur, Saint-Hyacinthe 0c…01, église d'origine),
-- fidele-test@ (Église test, autre communauté). Tout est annulé. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(12);

create temporary table mhc_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on mhc_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from mhc_sessions;
create function tests.mhc_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.mhc_sessions where email = p_email)))::text, true);
end;
$$;

-- fidele@ a aussi une appartenance (plus ancienne) à Montréal, qui n'est pas son église d'origine
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at) values
  ('ae0000e0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000000-0000-4000-8000-000000000009', 'member', false, now() - interval '5 years');

-- Autorisé
select tests.mhc_login('fidele@test.local');
select results_eq(
  $$ select person_id, membership_id, church_id, timezone from public.my_home_church('0a000000-0000-4000-8000-000000000001') $$,
  $$ values ('ad000000-0000-4000-8000-000000000009'::uuid, 'ae000000-0000-4000-8000-000000000009'::uuid,
             '0c000000-0000-4000-8000-000000000001'::uuid, 'America/Toronto'::text) $$,
  'le fidèle obtient SON église d''origine, même avec une appartenance plus ancienne ailleurs');
select is((select church_name from public.my_home_church('0a000000-0000-4000-8000-000000000001')),
  'Vases d''honneur Saint-Hyacinthe', 'avec le nom de l''église');
select is((select count(*)::integer from public.my_home_church('0a000000-0000-4000-8000-000000000001')), 1,
  'une seule ligne');

-- Sans église d'origine : la plus ancienne appartenance active
select tests.clear_authentication();
update public.memberships set is_home_church = false where id = 'ae000000-0000-4000-8000-000000000009';
select tests.mhc_login('fidele@test.local');
select is((select church_id from public.my_home_church('0a000000-0000-4000-8000-000000000001')),
  '0c000000-0000-4000-8000-000000000003'::uuid, 'sans église d''origine : la plus ancienne appartenance');

-- Une appartenance archivée ne compte plus
select tests.clear_authentication();
update public.memberships set archived_at = now() where id = 'ae0000e0-0000-4000-8000-000000000001';
select tests.mhc_login('fidele@test.local');
select is((select church_id from public.my_home_church('0a000000-0000-4000-8000-000000000001')),
  '0c000000-0000-4000-8000-000000000001'::uuid, 'une appartenance archivée est ignorée');

-- Isolation entre communautés : rien pour une autre communauté, dans les deux sens
select is((select count(*)::integer from public.my_home_church('0a000000-0000-4000-8000-000000000002')), 0,
  'isolation : le fidèle de Vases d''honneur n''obtient rien de l''Église test');
select tests.mhc_login('fidele-test@test.local');
select is((select church_id from public.my_home_church('0a000000-0000-4000-8000-000000000002')),
  '0c000000-0000-4000-8000-000000000002'::uuid, 'le fidèle de l''Église test obtient la sienne');
select is((select count(*)::integer from public.my_home_church('0a000000-0000-4000-8000-000000000001')), 0,
  'isolation : et rien de Vases d''honneur');

-- Refusé : session révoquée, fiche anonymisée, visiteur non connecté
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from mhc_sessions where email = 'fidele@test.local');
select tests.mhc_login('fidele@test.local');
select is((select count(*)::integer from public.my_home_church('0a000000-0000-4000-8000-000000000001')), 0,
  'refusé : une session révoquée');
select tests.clear_authentication();
update auth.sessions set not_after = null where id = (select session_id from mhc_sessions where email = 'fidele@test.local');
update public.persons set anonymized_at = now() where id = 'ad000000-0000-4000-8000-000000000009';
select tests.mhc_login('fidele@test.local');
select is((select count(*)::integer from public.my_home_church('0a000000-0000-4000-8000-000000000001')), 0,
  'refusé : une fiche anonymisée');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select * from public.my_home_church('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is(has_function_privilege('service_role', 'public.my_home_church(uuid)', 'execute'), false,
  'GRANT explicite : authenticated seulement');

select * from finish();
rollback;
