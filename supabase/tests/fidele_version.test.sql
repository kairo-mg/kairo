-- Informations à jour pour tous les fidèles · fidele_version : l'empreinte de ce que l'espace fidèle affiche. Elle
-- change quand une annonce arrive ou est retirée, quand le direct commence ou s'arrête, quand un programme est ajouté,
-- déplacé ou retiré ; elle ne change pas quand la personne lit une notification. Autorisé, refusé, isolation.
-- Comptes (seed.sql) : agenda-fidele@ (« Agenda », Montréal 0c…03), fidele-test@ (Église test, autre communauté).
-- Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(14);

create temporary table fv_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on fv_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from fv_sessions;
create function tests.fv_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.fv_sessions where email = p_email)))::text, true);
end;
$$;
-- La dernière empreinte vue, pour comparer après chaque changement
create temporary table fv (etape text primary key, v text);
grant select, insert on fv to authenticated;
create function tests.fv_lire(p_etape text) returns text language plpgsql as $$
begin
  perform tests.fv_login('agenda-fidele@test.local');
  insert into pg_temp.fv values (p_etape, public.fidele_version('0a000000-0000-4000-8000-000000000001'));
  perform tests.clear_authentication();
  return (select v from pg_temp.fv where etape = p_etape);
end;
$$;

-- Autorisé
select isnt(tests.fv_lire('depart'), null, 'une empreinte pour une personne connectée');
select is(tests.fv_lire('encore'), (select v from fv where etape = 'depart'), 'rien n''a changé : la même empreinte');

-- Une annonce à toute l'église de Montréal (données fictives)
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status,
                             sent_at, show_on_home)
values ('a10000f1-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
        '0c000000-0000-4000-8000-000000000003', 'ad000004-0000-4000-8000-000000000001', 'Annonce fictive',
        'Texte fictif.', '{"cible": {"type": "church"}}', array['app'], 'sent', now(), true);
insert into public.message_recipients (community_id, church_id, message_id, person_id)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
        'a10000f1-0000-4000-8000-000000000001', 'ad00000f-0000-4000-8000-000000000001');
insert into public.notifications (community_id, church_id, person_id, kind, message_id)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
        'ad00000f-0000-4000-8000-000000000001', 'message', 'a10000f1-0000-4000-8000-000000000001');
select isnt(tests.fv_lire('annonce'), (select v from fv where etape = 'depart'), 'une annonce reçue change l''empreinte');

update public.notifications set read_at = now() where message_id = 'a10000f1-0000-4000-8000-000000000001';
update public.message_recipients set read_at = now() where message_id = 'a10000f1-0000-4000-8000-000000000001';
select is(tests.fv_lire('lue'), (select v from fv where etape = 'annonce'),
  'la lire ne change rien (l''écran ne se relance pas pour ça)');

update public.messages set archived_at = now() where id = 'a10000f1-0000-4000-8000-000000000001';
select isnt(tests.fv_lire('retiree'), (select v from fv where etape = 'lue'), 'une annonce retirée change l''empreinte');

-- Le direct commence, puis s'arrête
insert into public.live_platforms (id, community_id, church_id, name, url) values
  ('a40000f1-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000003', 'Plateforme fictive', 'https://example.org/direct');
insert into public.live_sessions (id, community_id, church_id, started_by, platform_ids) values
  ('a41000f1-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
   '0c000000-0000-4000-8000-000000000003', 'ad000004-0000-4000-8000-000000000001',
   array['a40000f1-0000-4000-8000-000000000001']::uuid[]);
select isnt(tests.fv_lire('direct'), (select v from fv where etape = 'retiree'), 'le direct qui commence change l''empreinte');
update public.live_sessions set ended_at = now(), ended_by = started_by where id = 'a41000f1-0000-4000-8000-000000000001';
select isnt(tests.fv_lire('fin'), (select v from fv where etape = 'direct'), 'le direct qui s''arrête change l''empreinte');

-- Un programme déplacé, puis retiré (le culte de célébration fictif du seed, à Montréal)
update public.services set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
  where id = 'a7200005-0000-4000-8000-000000000001';
select isnt(tests.fv_lire('deplace'), (select v from fv where etape = 'fin'), 'un programme déplacé change l''empreinte');
update public.services set archived_at = now() where id = 'a7200005-0000-4000-8000-000000000001';
select isnt(tests.fv_lire('archive'), (select v from fv where etape = 'deplace'), 'un programme retiré change l''empreinte');

-- Isolation : un programme d'une AUTRE église (Saint-Hyacinthe) ne la touche pas
update public.services set title = title || ' (modifié)' where church_id = '0c000000-0000-4000-8000-000000000001';
select is(tests.fv_lire('ailleurs'), (select v from fv where etape = 'archive'),
  'isolation : un changement dans une autre église ne change rien');

-- Isolation entre communautés
select tests.fv_login('agenda-fidele@test.local');
select is(public.fidele_version('0a000000-0000-4000-8000-000000000002'), null,
  'isolation : rien pour une communauté où la personne n''a pas de fiche');

-- Refusé
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from fv_sessions where email = 'fidele-test@test.local');
select tests.fv_login('fidele-test@test.local');
select is(public.fidele_version('0a000000-0000-4000-8000-000000000002'), null,
  'refusé : une session révoquée ne rend rien');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.fidele_version('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is((select prosecdef from pg_proc where oid = 'public.fidele_version(uuid)'::regprocedure), false,
  'SECURITY INVOKER : aucun droit nouveau, la RLS de la personne s''applique');

select * from finish();
rollback;
