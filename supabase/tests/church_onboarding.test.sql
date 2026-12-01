-- V07-11 · church_onboarding : la liste du démarrage d'une église, calculée à partir des données. Chaque étape est
-- vérifiée par différence (avant, après l'ajout d'une donnée fictive) : les autres tests et le seed peuvent en ajouter
-- sans casser celui-ci. Autorisé (super admin aal2), refusé (pasteur, aal1, autre église, autre communauté, visiteur
-- non connecté). Comptes (seed.sql) : superadmin@ et pasteur@ (Saint-Hyacinthe 0c…01), superadmin-test@ (Église test,
-- autre communauté). Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(16);

create temporary table co_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on co_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from co_sessions;
create function tests.co_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.co_sessions where email = p_email)))::text, true);
end;
$$;

-- L'état avant
select tests.co_login('superadmin@test.local');
create temporary table co_avant as select public.church_onboarding('0c000000-0000-4000-8000-000000000001') as e;
grant select on co_avant to authenticated;
select is((select e ->> 'branding' from co_avant), 'true', 'le logo de la communauté est posé (seed)');
select is((select jsonb_typeof(e -> 'donation_categories') from co_avant), 'number',
  'module Dons actif : les catégories sont comptées');
select is((select e -> 'training' from co_avant), '{"opened": false, "team": 0}'::jsonb,
  'pas encore d''église de formation');

-- Des données fictives : un culte régulier, une tribu, un département, une catégorie de dons, deux invitations (l'une
-- utilisée), une présence par le QR de l'entrée et une à la main
select tests.clear_authentication();
insert into public.service_types (id, community_id, church_id, name) values
  ('a70000c0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'Culte (démarrage fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location) values
  ('a71000c0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a70000c0-0000-4000-8000-000000000001', 'Culte (démarrage fictif)', '2030-03-03 10:00', 90, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, location) values
  ('a72000c0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a71000c0-0000-4000-8000-000000000001', 'a70000c0-0000-4000-8000-000000000001', 'Culte (démarrage fictif)',
   '2030-03-03 15:00+00', '2030-03-03 16:30+00', '2030-03-03 15:00+00', 'church', 'Salle');
insert into public.tribes (community_id, church_id, name) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Tribu (démarrage fictif)');
insert into public.departments (community_id, church_id, name) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Département (démarrage fictif)');
insert into public.donation_categories (community_id, church_id, name) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Catégorie (démarrage fictif)');
insert into public.invitations (community_id, church_id, email, first_name, last_name, role, token_hash, expires_at, used_at)
values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'demarrage-1@test.local', 'Un', 'Test',
   'welcome', encode(sha256('demarrage-1'), 'hex'), now() + interval '1 hour', now()),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'demarrage-2@test.local', 'Deux', 'Test',
   'media', encode(sha256('demarrage-2'), 'hex'), now() + interval '1 hour', null);
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'a72000c0-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000009', 'qr_screen', false),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'a72000c0-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000006', 'manual', false);

select tests.co_login('superadmin@test.local');
create temporary table co_apres as select public.church_onboarding('0c000000-0000-4000-8000-000000000001') as e;
grant select on co_apres to authenticated;
select is(
  (select jsonb_build_object(
     'schedules', (p.e ->> 'schedules')::int - (a.e ->> 'schedules')::int,
     'tribes', (p.e ->> 'tribes')::int - (a.e ->> 'tribes')::int,
     'departments', (p.e ->> 'departments')::int - (a.e ->> 'departments')::int,
     'donation_categories', (p.e ->> 'donation_categories')::int - (a.e ->> 'donation_categories')::int)
   from co_avant a, co_apres p),
  '{"schedules": 1, "tribes": 1, "departments": 1, "donation_categories": 1}'::jsonb,
  'un culte régulier, une tribu, un département, une catégorie de plus');
select is(
  (select jsonb_build_object(
     'total', (p.e #>> '{invitations,total}')::int - (a.e #>> '{invitations,total}')::int,
     'activated', (p.e #>> '{invitations,activated}')::int - (a.e #>> '{invitations,activated}')::int)
   from co_avant a, co_apres p),
  '{"total": 2, "activated": 1}'::jsonb, 'deux responsables invités, dont un a activé son compte');
select is(
  (select jsonb_build_object(
     'qr', (p.e ->> 'qr_checkins')::int - (a.e ->> 'qr_checkins')::int,
     'toutes', (p.e ->> 'attendances')::int - (a.e ->> 'attendances')::int)
   from co_avant a, co_apres p),
  '{"qr": 1, "toutes": 2}'::jsonb, 'une présence par le QR de l''entrée, deux en tout');

-- Une nouvelle invitation pour la MÊME adresse ne compte qu'une personne ; une invitation révoquée ne compte pas
select tests.clear_authentication();
-- Renvoyer une invitation : l'ancienne est révoquée, une nouvelle part (une seule en attente par adresse)
update public.invitations set revoked_at = now() where email = 'demarrage-2@test.local';
insert into public.invitations (community_id, church_id, email, first_name, last_name, role, token_hash, expires_at,
                                revoked_at) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'demarrage-2@test.local', 'Deux', 'Test',
   'media', encode(sha256('demarrage-2b'), 'hex'), now() + interval '1 hour', null),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'demarrage-3@test.local', 'Trois',
   'Test', 'media', encode(sha256('demarrage-3'), 'hex'), now() + interval '1 hour', now());
select tests.co_login('superadmin@test.local');
select is(
  (public.church_onboarding('0c000000-0000-4000-8000-000000000001') #>> '{invitations,total}')::int
    - (select (e #>> '{invitations,total}')::int from co_apres),
  0, 'une adresse réinvitée compte une fois ; une invitation révoquée ne compte pas');

-- L'église de formation : ouverte (le super admin y a un rôle), puis l'équipe (une deuxième personne)
select tests.clear_authentication();
insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency, is_training)
select '0c0000c0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', c.cell_id, 'formation-demarrage',
       'Formation (démarrage fictif)', 'Saint-Hyacinthe', 'CA', 'fr', 'America/Toronto', 'CAD', true
from kairo.churches c where c.id = '0c000000-0000-4000-8000-000000000001';
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae0000c0-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c0000c0-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000004', 'member', false),
  ('ae0000c0-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c0000c0-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000006', 'member', false);
insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('0a000000-0000-4000-8000-000000000001', '0c0000c0-0000-4000-8000-000000000001', 'ae0000c0-0000-4000-8000-000000000001',
   'super_admin', 'church', null, false);
select tests.co_login('superadmin@test.local');
select is(public.church_onboarding('0c000000-0000-4000-8000-000000000001') -> 'training',
  '{"opened": true, "team": 1}'::jsonb, 'formation ouverte, sans équipe encore');
select tests.clear_authentication();
insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('0a000000-0000-4000-8000-000000000001', '0c0000c0-0000-4000-8000-000000000001', 'ae0000c0-0000-4000-8000-000000000002',
   'welcome', 'church', null, false);
select tests.co_login('superadmin@test.local');
select is(public.church_onboarding('0c000000-0000-4000-8000-000000000001') -> 'training',
  '{"opened": true, "team": 2}'::jsonb, 'l''équipe d''accueil est ajoutée');

-- Module Dons inactif : l'étape des catégories disparaît (null)
select tests.clear_authentication();
update kairo.community_modules set enabled = false
  where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'donations';
select tests.co_login('superadmin@test.local');
select is(public.church_onboarding('0c000000-0000-4000-8000-000000000001') -> 'donation_categories', 'null'::jsonb,
  'module Dons inactif : pas d''étape « catégories de dons »');

-- Refusé
select tests.co_login('pasteur@test.local');
select throws_ok($$ select public.church_onboarding('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : le pasteur n''est pas super admin');
select tests.co_login('superadmin@test.local', 'aal1');
select throws_ok($$ select public.church_onboarding('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : sans double authentification (aal1)');
select tests.co_login('superadmin-test@test.local');
select throws_ok($$ select public.church_onboarding('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'isolation : le super admin d''une autre communauté ne lit rien de Vases d''honneur');
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from co_sessions where email = 'superadmin@test.local');
select tests.co_login('superadmin@test.local');
select throws_ok($$ select public.church_onboarding('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : une session révoquée');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.church_onboarding('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is(has_function_privilege('service_role', 'public.church_onboarding(uuid)', 'execute'), false,
  'GRANT explicite : authenticated seulement');

select * from finish();
rollback;
