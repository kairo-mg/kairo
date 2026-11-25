-- Lot 29 · La saisie des dons (V07-04) et les exports journalisés (V07-09). Personnes fictives ; tout est annulé.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(39);

create temporary table lot29_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot29_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot29_sessions;
create function tests.lot29_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot29_sessions where email = p_email)))::text, true);
end;
$$;
-- Un culte passé à Saint-Hyacinthe (hier, 10 h) et la présence de fidele@
insert into public.service_types (id, community_id, church_id, name) values
  ('a7000029-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Quêtes (fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location)
values ('a7100029-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
        'a7000029-0000-4000-8000-000000000001', 'Culte des quêtes (fictif)',
        ((now() at time zone 'America/Toronto')::date - 1) + time '10:00', 90, 'church', 'Salle (fictive)');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
select 'a7200029-0000-4000-8000-000000000001', community_id, church_id, id, service_type_id, title,
       local_start at time zone 'America/Toronto', (local_start + interval '90 minutes') at time zone 'America/Toronto',
       local_start at time zone 'America/Toronto', 'church', location
from public.service_schedules where id = 'a7100029-0000-4000-8000-000000000001';
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'a7200029-0000-4000-8000-000000000001',
        'ad000000-0000-4000-8000-000000000009', 'manual', false);
create temporary table lot29_c as select
  '0c000000-0000-4000-8000-000000000001'::uuid as eglise,
  'a7200029-0000-4000-8000-000000000001'::uuid as culte,
  'd0d00000-0000-4000-8000-000000000001'::uuid as comptant,
  ((now() at time zone 'America/Toronto')::date - 1) as hier;
grant select on lot29_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Les quêtes d'un culte (V07-04)
-- ---------------------------------------------------------------------------
select tests.lot29_login('tresorier@test.local');
select is(public.record_offerings((select eglise from lot29_c), (select culte from lot29_c), (select comptant from lot29_c),
  '[{"category": "d0c00000-0000-4000-8000-000000000001", "amount_cents": 45000},
    {"category": "d0c00000-0000-4000-8000-000000000002", "amount_cents": 12575}]'), 2,
  'le trésorier saisit les quêtes du culte : deux catégories');
select results_eq($$ select amount_cents, donated_on, service_id, person_id from public.donations order by amount_cents $$,
  $$ values (12575, (select hier from lot29_c), (select culte from lot29_c), null::uuid),
            (45000, (select hier from lot29_c), (select culte from lot29_c), null::uuid) $$,
  'datées du jour du culte, rattachées au culte, sans donateur');
select throws_ok($$ select public.record_offerings((select eglise from lot29_c), (select culte from lot29_c), (select comptant from lot29_c),
  '[{"category": "d0c00000-0000-4000-8000-000000000003", "amount_cents": 100},
    {"category": "d0c00000-0000-4000-8000-000000000003", "amount_cents": 200}]') $$,
  '23514', null, 'la même catégorie deux fois : refusée');
select throws_ok($$ select public.record_offerings((select eglise from lot29_c), (select culte from lot29_c), (select comptant from lot29_c), '[]') $$,
  '23514', null, 'aucune ligne : refusée');
select throws_ok($$ select public.record_offerings((select eglise from lot29_c), (select culte from lot29_c), (select comptant from lot29_c),
  '[{"category": "d0c00000-0000-4000-8000-000000000003", "amount_cents": 100},
    {"category": "d0c00000-0000-4000-8000-000000000004", "amount_cents": 0}]') $$,
  '23514', null, 'une ligne fausse : tout est refusé');
select is((select count(*)::integer from public.donations), 2, '... et rien n''est enregistré (tout ou rien)');
select throws_ok($$ select public.record_offerings((select eglise from lot29_c), 'a7200005-0000-4000-8000-000000000001',
  (select comptant from lot29_c), '[{"category": "d0c00000-0000-4000-8000-000000000003", "amount_cents": 100}]') $$,
  '23514', null, 'un culte d''une autre église : refusé');

-- Le donateur, puis le don nominatif
select results_eq($$ select first_name, last_name from public.donor_directory((select eglise from lot29_c), 'fidèle t') $$,
  $$ values ('Fidèle', 'Test') $$, 'trouver le donateur par son nom');
select is_empty($$ select * from public.donor_directory((select eglise from lot29_c), 'f') $$, 'une seule lettre : rien');
select is_empty($$ select * from public.donor_directory((select eglise from lot29_c), '%%') $$, 'les jokers ne listent pas tout');
select is_empty($$ select * from public.donor_directory((select eglise from lot29_c), 'Espérance') $$,
  'une personne d''une autre église : introuvable');
select lives_ok($$ select public.record_donation((select eglise from lot29_c), 'd0c00000-0000-4000-8000-000000000001',
  (select comptant from lot29_c), 10000, (select hier from lot29_c), null, 'ad000000-0000-4000-8000-000000000009') $$,
  'un don nominatif de 100,00 $');
select results_eq($$ select amount_cents, is_named, donor_name from public.donation_register((select eglise from lot29_c),
  (select hier from lot29_c), (select hier from lot29_c)) order by amount_cents $$,
  $$ values (10000, true, 'Fidèle Test'), (12575, false, null), (45000, false, null) $$,
  'le registre du trésorier : le nom du donateur');
select tests.clear_authentication();

select tests.lot29_login('pasteur@test.local');
select results_eq($$ select amount_cents, donor_name from public.donation_register((select eglise from lot29_c),
  (select hier from lot29_c), (select hier from lot29_c)) order by amount_cents $$,
  $$ values (12575, null::text), (45000, null::text) $$, 'le registre du pasteur : les quêtes, aucun don nominatif');
select is_empty($$ select * from public.donor_directory((select eglise from lot29_c), 'fidèle') $$,
  'le pasteur ne cherche pas de donateur');
select throws_ok($$ select public.record_offerings((select eglise from lot29_c), (select culte from lot29_c), (select comptant from lot29_c),
  '[{"category": "d0c00000-0000-4000-8000-000000000003", "amount_cents": 100}]') $$,
  '42501', null, 'le pasteur ne saisit pas les quêtes');
select tests.clear_authentication();

select tests.lot29_login('accueil@test.local');
select is_empty($$ select * from public.donation_register((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, 'l''accueil : aucun registre');
select tests.clear_authentication();
select tests.lot29_login('fidele@test.local', 'aal1');
select is_empty($$ select * from public.donation_register((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, 'le donateur ne lit pas le registre');
select tests.clear_authentication();
select tests.lot29_login('tresorier@test.local');
select is_empty($$ select * from public.donation_register((select eglise from lot29_c), (select hier from lot29_c) - 400,
  (select hier from lot29_c)) $$, 'plus d''un an d''un coup : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Les exports, journalisés (V07-09)
-- ---------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.data_exports'::regclass), 'RLS : journal des exports');
select tests.lot29_login('pasteur@test.local');
select results_eq($$ select service_title, first_name, method, is_visitor from public.export_attendances((select eglise from lot29_c),
  (select hier from lot29_c), (select hier from lot29_c)) $$,
  $$ values ('Culte des quêtes (fictif)', 'Fidèle', 'manual', false) $$, 'le pasteur exporte les présences');
select tests.clear_authentication();
select results_eq($$ select kind, row_count, filters ->> 'from' from public.data_exports
  where exported_by = 'ad000000-0000-4000-8000-000000000002' $$,
  $$ values ('attendances', 1, (select hier::text from lot29_c)) $$, 'l''export est journalisé : qui, quoi, filtres, lignes');
select ok(exists (select 1 from public.audit_log where table_name = 'data_exports'), '... et dans le journal d''audit');

select tests.lot29_login('tresorier@test.local');
select throws_ok($$ select * from public.export_attendances((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, '42501', null, 'le trésorier n''exporte pas les présences');
select is((select count(*)::integer from public.export_donations((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) where donor_name = 'Fidèle Test'), 1, 'le trésorier exporte les dons, donateur compris');
select results_eq($$ select kind, (filters ->> 'named')::boolean, row_count from public.data_exports
  where exported_by = 'ad000000-0000-4000-8000-000000000005' $$,
  $$ values ('donations', true, 3) $$, 'son export est journalisé (avec les noms)');
select throws_ok($$ select * from public.export_donations((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c) + 400) $$, '23514', null, 'une période de plus d''un an : refusée');
select throws_ok($$ insert into public.data_exports (community_id, church_id, kind, filters, row_count, exported_by)
  values ('0a000000-0000-4000-8000-000000000001', (select eglise from lot29_c), 'donations', '{}', 0,
          'ad000000-0000-4000-8000-000000000005') $$, '42501', null, 'aucune écriture directe dans le journal');
select tests.clear_authentication();

select tests.lot29_login('pasteur@test.local');
select results_eq($$ select amount_cents, is_named, donor_name from public.export_donations((select eglise from lot29_c),
  (select hier from lot29_c), (select hier from lot29_c)) order by amount_cents $$,
  $$ values (12575, false, null::text), (45000, false, null::text) $$, 'l''export du pasteur : les quêtes, aucun nom');
select tests.clear_authentication();
select is((select (filters ->> 'named')::boolean from public.data_exports
  where exported_by = 'ad000000-0000-4000-8000-000000000002' and kind = 'donations'), false, '... journalisé sans les noms');

select tests.lot29_login('accueil@test.local');
select throws_ok($$ select * from public.export_attendances((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, '42501', null, 'l''accueil n''exporte pas les présences');
select throws_ok($$ select * from public.export_donations((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, '42501', null, 'ni les dons');
select tests.clear_authentication();
select tests.lot29_login('pasteur@test.local', 'aal1');
select throws_ok($$ select * from public.export_attendances((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, '42501', null, 'sans double authentification : refusé');
select tests.clear_authentication();
select tests.lot29_login('superadmin-test@test.local');
select throws_ok($$ select * from public.export_donations((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, '42501', null, 'une autre communauté : refusé');
select tests.clear_authentication();

-- Qui lit le journal des exports
select tests.lot29_login('superadmin@test.local');
select is((select count(*)::integer from public.data_exports), 3, 'le super admin lit tous les exports de l''église');
select tests.clear_authentication();
select tests.lot29_login('tresorier@test.local');
select is((select count(*)::integer from public.data_exports), 1, 'le trésorier lit les siens');
select tests.clear_authentication();
select tests.lot29_login('accueil@test.local');
select is((select count(*)::integer from public.data_exports), 0, 'l''accueil : aucun');
select tests.clear_authentication();

-- Module Dons inactif : ni saisie, ni registre, ni export des dons
update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'donations';
select tests.lot29_login('tresorier@test.local');
select throws_ok($$ select public.record_offerings((select eglise from lot29_c), (select culte from lot29_c), (select comptant from lot29_c),
  '[{"category": "d0c00000-0000-4000-8000-000000000003", "amount_cents": 100}]') $$, '42501', null, 'module inactif : pas de saisie');
select throws_ok($$ select * from public.export_donations((select eglise from lot29_c), (select hier from lot29_c),
  (select hier from lot29_c)) $$, '42501', null, 'module inactif : pas d''export');
select tests.clear_authentication();

select * from finish();
rollback;
