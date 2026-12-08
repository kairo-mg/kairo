-- Lot P2 (suite) · P2-05 · fidele_agenda : l'agenda de l'espace fidèle en un appel. Autorisé, refusé, isolation entre
-- groupes et entre communautés. Comptes (seed.sql) : accueil-fidele@ (« Lecteur », Saint-Hyacinthe 0c…01, église
-- d'origine), fidele-test@ (Église test, autre communauté). Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(14);

create temporary table fa_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on fa_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from fa_sessions;
create function tests.fa_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.fa_sessions where email = p_email)))::text, true);
end;
$$;

-- Données fictives. Lecteur (ad000003…01) est membre active de la « Tribu 3 » de Saint-Hyacinthe.
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', m.id, 'tribe',
       'd1000000-0000-4000-8000-000000000003', 'active'
from public.memberships m where m.person_id = 'ad000003-0000-4000-8000-000000000001'
  and m.church_id = '0c000000-0000-4000-8000-000000000001';

-- Des programmes à Saint-Hyacinthe : un fini il y a 3 jours, un pour la Tribu 2 (pas la sienne) demain, un pour toute
-- l'église dans 3 jours, un pour la Tribu 3 (la sienne) dans 2 jours, un dans 70 jours (au-delà de la fenêtre), un
-- archivé dans 4 jours
insert into public.service_types (id, community_id, church_id, name) values
  ('a70000f1-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'Culte (agenda fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location) values
  ('a71000f1-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a70000f1-0000-4000-8000-000000000001', 'Culte (agenda fictif)', now()::timestamp, 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, audience_id, location)
select ('a72000f1-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000001', 'a71000f1-0000-4000-8000-000000000001',
       'a70000f1-0000-4000-8000-000000000001', 'Agenda fictif ' || n, now() + debut, now() + debut + interval '1 hour',
       now() + debut, public_vise, groupe::uuid, 'Salle fictive'
from (values (1, interval '-3 days', 'church', null), (2, interval '1 day', 'tribe', 'd1000000-0000-4000-8000-000000000002'),
             (3, interval '3 days', 'church', null), (4, interval '2 days', 'tribe', 'd1000000-0000-4000-8000-000000000003'),
             (5, interval '70 days', 'church', null), (6, interval '4 days', 'church', null)) as v (n, debut, public_vise, groupe);
update public.services set archived_at = now() where id = 'a72000f1-0000-4000-8000-000000000006';

-- Autorisé
select tests.fa_login('accueil-fidele@test.local');
create temporary table fa as
  select public.fidele_agenda('0a000000-0000-4000-8000-000000000001', now() - interval '1 day',
                              now() + interval '60 days') as a;
grant select on fa to authenticated;
select is((select a -> 'church' ->> 'id' from fa), '0c000000-0000-4000-8000-000000000001', 'SON église d''origine');
select is((select a -> 'church' ->> 'timezone' from fa), 'America/Toronto', 'avec son fuseau');
select is((select (a ->> 'agenda')::boolean from fa), true, 'le module Agenda est actif');
select is(
  (select array_agg(x ->> 'title' order by o) from fa, jsonb_array_elements(a -> 'services') with ordinality e(x, o)
   where x ->> 'title' like 'Agenda fictif %'),
  array['Agenda fictif 4', 'Agenda fictif 3'],
  'SA tribu et toute l''église, dans l''ordre ; ni une autre tribu, ni un programme fini, archivé ou hors fenêtre');
select is(
  (select x ->> 'group_name' from fa, jsonb_array_elements(a -> 'services') x where x ->> 'title' = 'Agenda fictif 4'),
  'Tribu 3', 'avec le nom de son groupe');
select is(
  (select x ->> 'audience' from fa, jsonb_array_elements(a -> 'services') x where x ->> 'title' = 'Agenda fictif 3'),
  'church', 'et le public du programme');

-- Une fois sa tribu quittée : seulement les programmes de toute l'église
select tests.clear_authentication();
update public.group_members set status = 'left' where group_id = 'd1000000-0000-4000-8000-000000000003'
  and membership_id in (select id from public.memberships where person_id = 'ad000003-0000-4000-8000-000000000001');
select tests.fa_login('accueil-fidele@test.local');
select is(
  (select array_agg(x ->> 'title' order by o)
   from jsonb_array_elements(public.fidele_agenda('0a000000-0000-4000-8000-000000000001', now() - interval '1 day',
                                                  now() + interval '60 days') -> 'services') with ordinality e(x, o)
   where x ->> 'title' like 'Agenda fictif %'),
  array['Agenda fictif 3'], 'sans sa tribu : le programme de toute l''église seulement');

-- Sans appartenance active : ni église ni programme
select tests.clear_authentication();
update public.memberships set archived_at = now() where person_id = 'ad000003-0000-4000-8000-000000000001';
select tests.fa_login('accueil-fidele@test.local');
select is(public.fidele_agenda('0a000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '60 days'),
  '{"church": null, "agenda": false, "services": []}'::jsonb, 'sans appartenance : ni église ni programme');

-- Isolation entre communautés
select is(public.fidele_agenda('0a000000-0000-4000-8000-000000000002', now() - interval '1 day', now() + interval '60 days'),
  null, 'isolation : rien de l''Église test pour une personne de Vases d''honneur');
select tests.fa_login('fidele-test@test.local');
select is(public.fidele_agenda('0a000000-0000-4000-8000-000000000001', now() - interval '1 day', now() + interval '60 days'),
  null, 'isolation : rien de Vases d''honneur pour une personne de l''Église test');

-- Refusé
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from fa_sessions where email = 'fidele-test@test.local');
select tests.fa_login('fidele-test@test.local');
select is(public.fidele_agenda('0a000000-0000-4000-8000-000000000002', now() - interval '1 day', now() + interval '60 days'),
  null, 'refusé : une session révoquée ne rend rien');
select tests.clear_authentication();
set local role anon;
select throws_ok(
  $$ select public.fidele_agenda('0a000000-0000-4000-8000-000000000001', now(), now() + interval '1 day') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is(has_function_privilege('service_role', 'public.fidele_agenda(uuid, timestamptz, timestamptz)', 'execute'), false,
  'GRANT explicite : authenticated seulement');
select is((select prosecdef from pg_proc where oid = 'public.fidele_agenda(uuid, timestamptz, timestamptz)'::regprocedure),
  false, 'SECURITY INVOKER : aucun droit nouveau, la RLS de la personne s''applique');

select * from finish();
rollback;
