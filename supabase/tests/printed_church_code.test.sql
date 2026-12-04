-- Décision 36 · Le QR IMPRIMÉ : un code fixe, régénérable, qui ouvre une page publique (nom, ville, programmes ouverts
-- à toute l'église) et une DEMANDE d'inscription validée par l'accueil. Rien n'est créé avant la validation.
-- Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(30);

-- ---------------------------------------------------------------------------
-- 1. Les portes : la page publique au navigateur ; les demandes et le rattachement à la clé secrète seulement
-- ---------------------------------------------------------------------------
select ok(has_function_privilege('anon', 'public.church_public_page(uuid, text)', 'execute')
  and has_function_privilege('anon', 'public.church_public_services(uuid, text)', 'execute'),
  'la page publique : ouverte sans session');
select ok(not has_function_privilege('anon', 'public.rotate_church_public_code(uuid, text)', 'execute'),
  'régénérer : jamais sans session');
select ok(not has_function_privilege('authenticated',
  'public.submit_registration_request(uuid, text, text, text, text, text, text, date, text, public.membership_status, text, jsonb)',
  'execute'), 'déposer une demande : le serveur seulement (après Zod et la limite)');
select ok(not has_function_privilege('authenticated', 'public.attach_requested_user(uuid, uuid, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.claim_phone_person(uuid, text, uuid)', 'execute'),
  'relier un compte, reprendre une fiche : le serveur seulement');
select ok(not has_table_privilege('authenticated', 'public.registration_requests', 'insert')
  and not has_table_privilege('authenticated', 'public.church_public_codes', 'insert'),
  'aucune écriture directe dans les deux tables');

-- Sessions actives (aal2) pour les comptes de test
create temporary table pc_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on pc_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from pc_sessions;
create function tests.pc_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.pc_sessions where email = p_email)))::text, true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Créer et régénérer : le pasteur et le super admin seulement
-- ---------------------------------------------------------------------------
select tests.pc_login('accueil@test.local');
select throws_ok($$ select public.rotate_church_public_code('0c000000-0000-4000-8000-000000000001',
  'AccueilAccueilAccueil0') $$, '42501', null, 'l''accueil ne crée pas le code imprimé');
select tests.pc_login('fidele@test.local');
select throws_ok($$ select public.rotate_church_public_code('0c000000-0000-4000-8000-000000000001',
  'FideleFideleFideleFid0') $$, '42501', null, 'un fidèle non plus');
select tests.pc_login('pasteur@test.local');
select lives_ok($$ select public.rotate_church_public_code('0c000000-0000-4000-8000-000000000001',
  'PremierCodePremierCod1') $$, 'le pasteur crée le code');
select lives_ok($$ select public.rotate_church_public_code('0c000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2') $$, '... puis le régénère');
select is((select count(*)::int from public.church_public_codes
  where church_id = '0c000000-0000-4000-8000-000000000001' and revoked_at is null), 1,
  'un seul code actif à la fois (lu par le pasteur)');
select tests.pc_login('fidele@test.local');
select is((select count(*)::int from public.church_public_codes), 0, 'un fidèle ne lit pas les codes');

-- ---------------------------------------------------------------------------
-- 3. La page publique, sans session
-- ---------------------------------------------------------------------------
select tests.clear_authentication();
set local role anon;
select is((select name from public.church_public_page('0a000000-0000-4000-8000-000000000001', 'DeuxiemeCodeDeuxieme_2')),
  'Vases d''honneur Saint-Hyacinthe', 'le code actif : l''église');
select is((select count(*)::int from public.church_public_page('0a000000-0000-4000-8000-000000000001',
  'PremierCodePremierCod1')), 0, 'l''ancien code ne mène plus nulle part');
select is((select count(*)::int from public.church_public_page('0a000000-0000-4000-8000-000000000002',
  'DeuxiemeCodeDeuxieme_2')), 0, 'le bon code sur une autre communauté : rien');
reset role;
-- Un culte d'une tribu et un culte passé ne sortent jamais par la page publique
insert into public.service_types (id, community_id, church_id, name) values ('a736bbbb-0000-4000-8000-000000000001',
  '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Culte fictif');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start,
  duration_minutes, audience, location) values ('a736cccc-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000001', 'a736bbbb-0000-4000-8000-000000000001', 'Culte fictif',
  (now() at time zone 'America/Toronto') + interval '1 day', 120, 'church', 'Salle fictive');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
values ('a736aaaa-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000001', 'a736cccc-0000-4000-8000-000000000001',
  'a736bbbb-0000-4000-8000-000000000001', 'Programme public fictif', now() + interval '1 day',
  now() + interval '1 day 2 hours', now() + interval '1 day', 'church', 'Salle fictive'),
  ('a736aaaa-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000001', 'a736cccc-0000-4000-8000-000000000001',
  'a736bbbb-0000-4000-8000-000000000001', 'Programme passé fictif', now() - interval '2 days',
  now() - interval '2 days' + interval '1 hour', now() - interval '2 days', 'church', 'Salle fictive');
set local role anon;
select ok(exists (select 1 from public.church_public_services('0a000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2') where title = 'Programme public fictif'), 'un programme à venir, ouvert à toute l''église');
select ok(not exists (select 1 from public.church_public_services('0a000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2') where title = 'Programme passé fictif'), 'un programme passé : non');
reset role;
select is((select count(*)::int from public.church_public_services('0a000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2') p where not exists (select 1 from public.services s
  where s.title = p.title and s.starts_at = p.starts_at and s.audience = 'church')), 0,
  'seuls les programmes ouverts à toute l''église');

-- ---------------------------------------------------------------------------
-- 4. Déposer une demande (le serveur) : un code faux refusé, une demande en double remplacée
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.submit_registration_request('0a000000-0000-4000-8000-000000000001',
  'PremierCodePremierCod1', 'Ancien', 'Code', null, null, '450 555 0199', null, null, 'newcomer', 'v1') $$,
  '42501', null, 'l''ancien code ne dépose aucune demande');
create temporary table pc_ids (nom text, id uuid);
insert into pc_ids select 'tel', public.submit_registration_request('0a000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2', 'Demande', 'Fictive', 'female', null, '450 555 0199', null, 'friend', 'newcomer', 'v1');
insert into pc_ids select 'tel2', public.submit_registration_request('0a000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2', 'Demande', 'Corrigée', 'female', null, '450 555 0199', null, 'friend', 'visitor', 'v1');
select is((select id from pc_ids where nom = 'tel2'), (select id from pc_ids where nom = 'tel'),
  'le même numéro, encore en attente : la demande est remplacée, pas doublée');
insert into pc_ids select 'courriel', public.submit_registration_request('0a000000-0000-4000-8000-000000000001',
  'DeuxiemeCodeDeuxieme_2', 'Courriel', 'Fictif', null, 'demande-fictive@test.local', null, null, null, 'visitor', 'v1');
select is((select count(*)::int from public.memberships m join public.persons p on p.id = m.person_id
  where p.last_name in ('Fictive', 'Corrigée', 'Fictif') and p.first_name in ('Demande', 'Courriel')), 0,
  'aucune fiche avant la validation');
grant select on pc_ids to authenticated;

-- ---------------------------------------------------------------------------
-- 5. La liste et la décision : l'accueil oui, un fidèle non
-- ---------------------------------------------------------------------------
select tests.pc_login('fidele@test.local');
select is((select count(*)::int from public.registration_requests), 0, 'un fidèle ne voit aucune demande');
select throws_ok($$ select * from public.review_registration_request((select id from pg_temp.pc_ids where nom = 'tel'),
  true) $$, '42501', null, '... et n''en valide aucune');
select tests.pc_login('accueil@test.local');
select is((select count(*)::int from public.registration_requests where decision is null), 2, 'l''accueil voit les demandes');
select is((select deja from public.review_registration_request((select id from pg_temp.pc_ids where nom = 'tel'), true)),
  false, 'l''accueil valide : la fiche est créée');
select throws_ok($$ select * from public.review_registration_request((select id from pg_temp.pc_ids where nom = 'tel'),
  false) $$, '23514', null, 'une demande déjà traitée ne se retraite pas');
select is((select email from public.review_registration_request((select id from pg_temp.pc_ids where nom = 'courriel'),
  true)), 'demande-fictive@test.local', 'avec un courriel : le serveur reçoit l''adresse pour créer le compte');
reset role;
select is((select p.last_name || '|' || m.status::text from public.registration_requests r
  join public.memberships m on m.id = r.membership_id join public.persons p on p.id = m.person_id
  where r.id = (select id from pc_ids where nom = 'tel')), 'Corrigée|visitor', 'la fiche porte la demande corrigée');

-- ---------------------------------------------------------------------------
-- 6. Sans courriel : au prochain scan du QR tournant, le compte créé pour ce numéro reprend la fiche
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, phone, raw_app_meta_data)
values ('00000000-0000-0000-0000-000000000000', 'ab360000-0000-4000-8000-000000000001', 'authenticated',
  'authenticated', 'ab360000@sans-courriel.invalid', '14505550199', '{"provider": "email"}'),
  ('00000000-0000-0000-0000-000000000000', 'ab360000-0000-4000-8000-000000000002', 'authenticated',
  'authenticated', 'ab360000-2@sans-courriel.invalid', '14505550100', '{"provider": "email"}');
select is(public.claim_phone_person('0c000000-0000-4000-8000-000000000001', '450-555-0100',
  'ab360000-0000-4000-8000-000000000002'), null, 'un autre numéro : aucune fiche reprise');
select is(public.claim_phone_person('0c000000-0000-4000-8000-000000000001', '(450) 555-0199',
  'ab360000-0000-4000-8000-000000000001'), (select membership_id from public.registration_requests
  where id = (select id from pc_ids where nom = 'tel')), 'le même numéro : la fiche validée reçoit le compte');
select is(public.claim_phone_person('0c000000-0000-4000-8000-000000000001', '(450) 555-0199',
  'ab360000-0000-4000-8000-000000000001'), null, '... une seule fois');

select * from finish();
rollback;
