-- Lot P2 · P2-03 · fidele_home : tout l'accueil de l'espace fidèle en un appel. Autorisé, refusé, isolation entre
-- églises et entre communautés. Comptes (seed.sql) : accueil-fidele@ (« Lecteur », Saint-Hyacinthe 0c…01, église
-- d'origine), fidele-test@ (Église test, autre communauté). Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(20);

create temporary table fh_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on fh_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from fh_sessions;
create function tests.fh_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.fh_sessions where email = p_email)))::text, true);
end;
$$;

-- Données fictives. Lecteur (ad000003…01) est aussi membre de Montréal (0c…03, pas son église d'origine) et de la
-- « Tribu 3 » de Saint-Hyacinthe.
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae0000f0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000003-0000-4000-8000-000000000001', 'member', false);
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', m.id, 'tribe',
       'd1000000-0000-4000-8000-000000000003', 'active'
from public.memberships m where m.person_id = 'ad000003-0000-4000-8000-000000000001'
  and m.church_id = '0c000000-0000-4000-8000-000000000001';

-- Cinq annonces de l'accueil reçues par Lecteur : quatre de Saint-Hyacinthe (la plus ancienne ne doit pas paraître :
-- trois au plus), une de Montréal (jamais sur l'accueil de Saint-Hyacinthe)
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status,
                             sent_at, show_on_home)
select ('a10000f0-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001', eglise::uuid,
       'ad000000-0000-4000-8000-000000000002', 'Annonce fictive ' || n, 'Texte fictif.', '{"cible": {"type": "church"}}',
       -- L'annonce de Montréal est la PLUS RÉCENTE : sans le filtre « son église », elle passerait en premier
       array['app'], 'sent', now() - make_interval(hours => case when n = 5 then 0 else n end) - interval '1 minute', true
from (values (1, '0c000000-0000-4000-8000-000000000001'), (2, '0c000000-0000-4000-8000-000000000001'),
             (3, '0c000000-0000-4000-8000-000000000001'), (4, '0c000000-0000-4000-8000-000000000001'),
             (5, '0c000000-0000-4000-8000-000000000003')) as v (n, eglise);
insert into public.message_recipients (community_id, church_id, message_id, person_id)
select m.community_id, m.church_id, m.id, 'ad000003-0000-4000-8000-000000000001'
from public.messages m where m.id::text like 'a10000f0-%';

-- Des programmes à Saint-Hyacinthe : un déjà fini, un pour la Tribu 2 (pas la sienne) demain, un pour toute l'église
-- dans 3 jours, un pour la Tribu 3 (la sienne) dans 2 jours, un dans 70 jours (au-delà de 60)
insert into public.service_types (id, community_id, church_id, name) values
  ('a70000f0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'Culte (accueil fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location) values
  ('a71000f0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a70000f0-0000-4000-8000-000000000001', 'Culte (accueil fictif)', now()::timestamp, 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, audience_id, location)
select ('a72000f0-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000001', 'a71000f0-0000-4000-8000-000000000001',
       'a70000f0-0000-4000-8000-000000000001', 'Programme fictif ' || n, now() + debut, now() + debut + interval '1 hour',
       now() + debut, public_vise, groupe::uuid, 'Salle fictive'
from (values (1, interval '-3 hours', 'church', null), (2, interval '1 day', 'tribe', 'd1000000-0000-4000-8000-000000000002'),
             (3, interval '3 days', 'church', null), (4, interval '2 days', 'tribe', 'd1000000-0000-4000-8000-000000000003'),
             (5, interval '70 days', 'church', null)) as v (n, debut, public_vise, groupe);

-- Autorisé
select tests.fh_login('accueil-fidele@test.local');
create temporary table fh as select public.fidele_home('0a000000-0000-4000-8000-000000000001') as a;
grant select on fh to authenticated;
select is((select a ->> 'first_name' from fh), 'Lecteur', 'le prénom de la personne connectée');
select is((select a -> 'church' ->> 'id' from fh), '0c000000-0000-4000-8000-000000000001', 'SON église d''origine');
select is((select a -> 'church' ->> 'timezone' from fh), 'America/Toronto', 'avec son fuseau');
select is((select a ->> 'unread' from fh)::integer,
  (select count(*)::integer from public.my_notifications('0a000000-0000-4000-8000-000000000001') where read_at is null),
  'le nombre de notifications non lues, le même que my_notifications');
select is((select jsonb_array_length(a -> 'announcements') from fh), 3, 'trois annonces au plus');
select is((select array_agg(x ->> 'title' order by o) from fh, jsonb_array_elements(a -> 'announcements') with ordinality e(x, o)),
  array['Annonce fictive 1', 'Annonce fictive 2', 'Annonce fictive 3'], 'les plus récentes d''abord');
select ok((select not (a -> 'announcements')::text like '%Annonce fictive 5%' from fh),
  'isolation : l''annonce de Montréal (une autre de ses églises) n''est pas sur cet accueil');
select is((select a -> 'next_service' ->> 'title' from fh), 'Programme fictif 4',
  'prochain programme : celui de SA tribu, pas celui d''une autre tribu ni un programme fini');
select is((select a -> 'next_service' ->> 'group_name' from fh), 'Tribu 3', 'avec le nom de son groupe');
select is((select (a ->> 'agenda')::boolean from fh), true, 'le module Agenda est actif');
select is((select a -> 'verse' ->> 'reference' from fh),
  (select reference from public.verse_of_the_day('0c000000-0000-4000-8000-000000000001')),
  'le verset du jour de son église');

-- Le prochain programme pour toute l'église, une fois sa tribu quittée
select tests.clear_authentication();
update public.group_members set status = 'left' where group_id = 'd1000000-0000-4000-8000-000000000003'
  and membership_id in (select id from public.memberships where person_id = 'ad000003-0000-4000-8000-000000000001');
select tests.fh_login('accueil-fidele@test.local');
select is((public.fidele_home('0a000000-0000-4000-8000-000000000001') -> 'next_service' ->> 'title'),
  'Programme fictif 3', 'sans sa tribu : le programme de toute l''église (70 jours : trop loin)');

-- Sans appartenance active : l'accueil sans les blocs de l'église
select tests.clear_authentication();
update public.memberships set archived_at = now() where person_id = 'ad000003-0000-4000-8000-000000000001';
select tests.fh_login('accueil-fidele@test.local');
select results_eq(
  $$ select a -> 'church', a -> 'announcements', a -> 'next_service', a -> 'verse'
     from (select public.fidele_home('0a000000-0000-4000-8000-000000000001') as a) x $$,
  $$ values ('null'::jsonb, '[]'::jsonb, 'null'::jsonb, 'null'::jsonb) $$,
  'sans appartenance : ni église, ni annonce, ni programme, ni verset');

-- Isolation entre communautés
select is(public.fidele_home('0a000000-0000-4000-8000-000000000002'), null,
  'isolation : rien de l''Église test pour une personne de Vases d''honneur');
select tests.fh_login('fidele-test@test.local');
select is(public.fidele_home('0a000000-0000-4000-8000-000000000001'), null,
  'isolation : rien de Vases d''honneur pour une personne de l''Église test');
select is((public.fidele_home('0a000000-0000-4000-8000-000000000002') -> 'church' ->> 'id'),
  '0c000000-0000-4000-8000-000000000002', 'la personne de l''Église test a son propre accueil');

-- Refusé
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from fh_sessions where email = 'fidele-test@test.local');
select tests.fh_login('fidele-test@test.local');
select is(public.fidele_home('0a000000-0000-4000-8000-000000000002'), null,
  'refusé : une session révoquée ne rend rien, pas même le prénom');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.fidele_home('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is(has_function_privilege('service_role', 'public.fidele_home(uuid, timestamptz)', 'execute'), false,
  'GRANT explicite : authenticated seulement');
select is((select prosecdef from pg_proc where oid = 'public.fidele_home(uuid, timestamptz)'::regprocedure), false,
  'SECURITY INVOKER : aucun droit nouveau, la RLS de la personne s''applique');

select * from finish();
rollback;
