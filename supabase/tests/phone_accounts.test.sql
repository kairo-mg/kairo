-- Décision 35 · Un espace fidèle avec un téléphone seulement, et un mot de passe avec son courriel OU son numéro.
-- Le numéro normalisé selon le pays de l'église ; le compte d'un numéro (inscription) et son adresse (connexion), à la
-- clé secrète SEULEMENT ; l'état du mot de passe (le provisoire n'est pas « choisi ») ; l'ancien mot de passe vérifié ;
-- l'accueil peut AJOUTER un courriel à une fiche inscrite avec son téléphone. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(24);

-- ---------------------------------------------------------------------------
-- 1. Le numéro au format international, d'après le pays
-- ---------------------------------------------------------------------------
select is(public.normalize_phone('(450) 555-0142', 'CA'), '14505550142', 'Canada : 10 chiffres, l''indicatif 1 ajouté');
select is(public.normalize_phone('1-450-555-0142', 'CA'), '14505550142', '... le 1 déjà écrit n''est pas doublé');
select is(public.normalize_phone('+33 6 12 34 56 78', 'CA'), '33612345678', 'un « + » : le numéro est déjà international');
select is(public.normalize_phone('06 12 34 56 78', 'FR'), '33612345678', 'France : le 0 national disparaît');
select is(public.normalize_phone('07 07 12 34 56', 'CI'), '2250707123456', 'Côte d''Ivoire : le 0 fait partie du numéro');
select is(public.normalize_phone('450 555 0142', 'XX'), null, 'pays inconnu et pas d''indicatif : on ne devine pas');

-- ---------------------------------------------------------------------------
-- 2. Les portes : la clé secrète seulement, sauf l'état de SON mot de passe
-- ---------------------------------------------------------------------------
select ok(not has_function_privilege('authenticated', 'public.normalize_phone(text, text)', 'execute'),
  'normalize_phone : fermée aux personnes connectées');
select ok(not has_function_privilege('authenticated', 'public.phone_account_for_church(uuid, text)', 'execute'),
  'phone_account_for_church : fermée aux personnes connectées');
select ok(not has_function_privilege('anon', 'public.login_email_for_phone(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public.login_email_for_phone(uuid, text)', 'execute'),
  'login_email_for_phone : fermée au navigateur (l''adresse d''un compte ne sort jamais)');
select ok(not has_function_privilege('authenticated', 'public.verify_user_password(uuid, text)', 'execute'),
  'verify_user_password : fermée au navigateur (sinon on devinerait un mot de passe sans limite)');
select ok(has_function_privilege('service_role', 'public.login_email_for_phone(uuid, text)', 'execute'),
  '... ouverte à la clé secrète');
select ok(has_function_privilege('authenticated', 'public.my_password_state()', 'execute')
  and not has_function_privilege('anon', 'public.my_password_state()', 'execute'),
  'my_password_state : la personne connectée seulement');

-- ---------------------------------------------------------------------------
-- 3. Une personne inscrite avec son téléphone, à Saint-Hyacinthe (Canada)
-- ---------------------------------------------------------------------------
select is((select user_id from public.phone_account_for_church('0c000000-0000-4000-8000-000000000001', '(450) 555-0177')),
  null, 'inscription : ce numéro n''a pas encore de compte');

insert into auth.users (instance_id, id, aud, role, email, phone, encrypted_password, raw_app_meta_data)
values ('00000000-0000-0000-0000-000000000000', 'ab350000-0000-4000-8000-000000000001', 'authenticated',
  'authenticated', 'ab350000@sans-courriel.invalid', '14505550177',
  extensions.crypt('un mot de passe provisoire', extensions.gen_salt('bf')),
  '{"provider": "email", "mot_de_passe_provisoire": true}');
insert into public.persons (id, community_id, user_id, first_name, last_name, phone)
values ('ad350000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
  'ab350000-0000-4000-8000-000000000001', 'Numéro', 'Fictif', '(450) 555-0177');
insert into public.memberships (id, community_id, church_id, person_id, status, consent_version, consent_at)
values ('ae350000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000001', 'ad350000-0000-4000-8000-000000000001', 'newcomer', 'v1', now());

select is((select phone || '|' || user_id::text from public.phone_account_for_church(
  '0c000000-0000-4000-8000-000000000001', '450.555.0177')),
  '14505550177|ab350000-0000-4000-8000-000000000001', '... ensuite : le même numéro, autrement écrit, a son compte');
select is((select count(*)::int from public.phone_account_for_church('0c00ffff-0000-4000-8000-000000000001', '450 555 0177')),
  0, 'une église inconnue : rien');

select is(public.login_email_for_phone('0a000000-0000-4000-8000-000000000001', '+1 450 555 0177'),
  'ab350000@sans-courriel.invalid', 'connexion : le numéro donne l''adresse (interne) du compte de CETTE communauté');
select is(public.login_email_for_phone('0a000000-0000-4000-8000-000000000002', '(450) 555-0177'),
  null, '... jamais pour une autre communauté (aucune fiche là-bas)');

-- ---------------------------------------------------------------------------
-- 4. Le mot de passe : provisoire (aucun), puis choisi ; l'ancien vérifié
-- ---------------------------------------------------------------------------
select tests.authenticate_as('ab350000@sans-courriel.invalid', 'aal1');
select is(public.my_password_state(), 'aucun', 'le mot de passe provisoire de l''inscription n''est pas « choisi »');
reset role;
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"mot_de_passe_provisoire": false}',
  encrypted_password = extensions.crypt('un cantique au matin', extensions.gen_salt('bf'))
  where id = 'ab350000-0000-4000-8000-000000000001';
select tests.authenticate_as('ab350000@sans-courriel.invalid', 'aal1');
select is(public.my_password_state(), 'choisi', '... choisi ensuite : le changer demandera l''ancien');
reset role;
select ok(public.verify_user_password('ab350000-0000-4000-8000-000000000001', 'un cantique au matin'),
  'le bon ancien mot de passe : vérifié');
select ok(not public.verify_user_password('ab350000-0000-4000-8000-000000000001', 'pas le bon'),
  'un mauvais : refusé');

-- ---------------------------------------------------------------------------
-- 5. L'accueil AJOUTE un courriel à cette fiche (compte à l'adresse interne) ; jamais de changement ensuite
-- ---------------------------------------------------------------------------
create temporary table pa_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on pa_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from pa_sessions;
create function tests.pa_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.pa_sessions where email = p_email)))::text, true);
end;
$$;

select tests.pa_login('accueil@test.local');
select lives_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae350000-0000-4000-8000-000000000001', 'Numéro', 'Fictif', '(450) 555-0177', 'numero-fictif@test.local') $$,
  'accueil : ajoute un courriel à la fiche d''un compte créé avec un téléphone');
reset role;
select is((select email from public.persons where id = 'ad350000-0000-4000-8000-000000000001'),
  'numero-fictif@test.local', '... enregistré sur la fiche');
select tests.pa_login('accueil@test.local');
select throws_ok($$ select public.admin_update_person('0c000000-0000-4000-8000-000000000001',
  'ae350000-0000-4000-8000-000000000001', 'Numéro', 'Fictif', '(450) 555-0177', 'autre-fictif@test.local') $$,
  '23503', null, '... mais le changer ensuite reste refusé : c''est le courriel d''un compte');

select * from finish();
rollback;
