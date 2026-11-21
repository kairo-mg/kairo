-- V02-10 · Activation : accept_invitation (aal2, bon courriel, invitation en attente) et codes de secours.
-- Sur les données de test (seed.sql) et les aides de _helpers.sql. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(25);

-- Préparation : le super admin invite deux personnes ; leurs comptes existent (créés à l'étape du mot de passe)
select tests.authenticate_as('superadmin@test.local');
select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'nouvelle@test.local', 'Nouvelle', 'Accueil', 'welcome', encode(sha256('jeton-nouvelle'), 'hex'));
select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'autre@test.local', 'Autre', 'Média', 'media', encode(sha256('jeton-autre'), 'hex'));
select tests.clear_authentication();
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000a0001', 'authenticated', 'authenticated', 'nouvelle@test.local'),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000a0002', 'authenticated', 'authenticated', 'autre@test.local');

-- ---------------------------------------------------------------------------
-- 1. Refusé
-- ---------------------------------------------------------------------------
select tests.authenticate_as('nouvelle@test.local', 'aal1');
select throws_ok($$ select public.accept_invitation(encode(sha256('jeton-nouvelle'), 'hex')) $$, '42501', null,
  'sans double authentification (aal1) : refusé');
select tests.clear_authentication();

select tests.authenticate_as('autre@test.local', 'aal2');
select throws_ok($$ select public.accept_invitation(encode(sha256('jeton-nouvelle'), 'hex')) $$, '42501', null,
  'l''invitation d''un AUTRE courriel : refusé (un lien transféré ne sert à rien)');
select tests.clear_authentication();

select tests.authenticate_as('nouvelle@test.local', 'aal2');
select throws_ok($$ select public.accept_invitation(encode(sha256('jeton-inconnu'), 'hex')) $$, 'P0002', null,
  'un jeton inconnu : refusé');
select tests.clear_authentication();

set local role anon;
select throws_ok($$ select public.accept_invitation(encode(sha256('jeton-nouvelle'), 'hex')) $$, '42501', null,
  'non connecté : aucun droit');
reset role;

-- ---------------------------------------------------------------------------
-- 2. Accepté : fiche, appartenance, rôle, invitation consommée
-- ---------------------------------------------------------------------------
select tests.authenticate_as('nouvelle@test.local', 'aal2');
select is(public.accept_invitation(encode(sha256('jeton-nouvelle'), 'hex')), '0c000000-0000-4000-8000-000000000001'::uuid,
  'avec aal2 et le bon courriel : accepté, l''église est renvoyée');
select results_eq($$ select first_name || ' ' || last_name || ' ' || email from public.persons where user_id = '00000000-0000-0000-0000-0000000a0001' $$,
  array['Nouvelle Accueil nouvelle@test.local'], 'sa fiche est créée, liée à son compte');
select results_eq($$ select m.status::text || ' ' || m.is_home_church::text || ' ' || m.church_id from public.memberships m join public.persons p on p.id = m.person_id where p.user_id = '00000000-0000-0000-0000-0000000a0001' $$,
  array['member true 0c000000-0000-4000-8000-000000000001'], 'son appartenance à Saint-Hyacinthe est créée, comme église d''origine');
select results_eq($$ select r.role::text || ' ' || r.scope_type from public.member_roles r join public.memberships m on m.id = r.membership_id join public.persons p on p.id = m.person_id where p.user_id = '00000000-0000-0000-0000-0000000a0001' $$,
  array['welcome church'], 'son rôle est celui de l''invitation');
select throws_ok($$ select public.accept_invitation(encode(sha256('jeton-nouvelle'), 'hex')) $$, 'P0002', null,
  'le même lien une deuxième fois : refusé (usage unique)');
select tests.clear_authentication();

select is((select used_at is not null from public.invitations where token_hash = encode(sha256('jeton-nouvelle'), 'hex')), true,
  'l''invitation est marquée utilisée');
set local role anon;
select is_empty($$ select * from public.invitation_by_token(encode(sha256('jeton-nouvelle'), 'hex')) $$, 'elle ne se lit plus par son jeton');
reset role;
select is((select count(*)::int from public.audit_log where table_name = 'member_roles' and actor_user_id = '00000000-0000-0000-0000-0000000a0001'), 1,
  'l''attribution du rôle est au journal d''audit, avec son auteur');

select tests.authenticate_as('accueil@test.local');
select results_eq($$ select count(*)::int from public.welcome_directory('0c000000-0000-4000-8000-000000000001') where email = 'nouvelle@test.local' $$, array[1],
  'l''accueil voit le nom/contact de la nouvelle fiche par la projection dédiée');
select tests.clear_authentication();

-- Une invitation expirée ne s'accepte plus
update public.invitations set created_at = now() - interval '73 hours', expires_at = now() - interval '1 hour'
where token_hash = encode(sha256('jeton-autre'), 'hex');
select tests.authenticate_as('autre@test.local', 'aal2');
select throws_ok($$ select public.accept_invitation(encode(sha256('jeton-autre'), 'hex')) $$, 'P0002', null,
  'une invitation de plus de 72 heures : refusée');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Codes de secours
-- ---------------------------------------------------------------------------
select tests.authenticate_as('nouvelle@test.local', 'aal1');
select throws_ok($$ select public.store_recovery_codes(array(select encode(sha256(('c' || g)::bytea), 'hex') from generate_series(1, 10) g)) $$,
  '42501', null, 'codes de secours sans aal2 : refusé');
select tests.clear_authentication();

select tests.authenticate_as('nouvelle@test.local', 'aal2');
select lives_ok($$ select public.store_recovery_codes(array(select encode(sha256(('c' || g)::bytea), 'hex') from generate_series(1, 10) g)) $$,
  'dix empreintes avec aal2 : enregistrées');
select throws_ok($$ select public.store_recovery_codes(array(select encode(sha256(('c' || g)::bytea), 'hex') from generate_series(1, 9) g)) $$,
  '22023', null, 'neuf codes : refusé (exactement dix)');
select throws_ok($$ select public.store_recovery_codes(array(select 'pas-une-empreinte' from generate_series(1, 10))) $$,
  '22023', null, 'des valeurs qui ne sont pas des empreintes : refusé');
select lives_ok($$ select public.store_recovery_codes(array(select encode(sha256(('d' || g)::bytea), 'hex') from generate_series(1, 10) g)) $$,
  'une nouvelle série est acceptée');
select throws_ok($$ select * from public.mfa_recovery_codes $$, '42501', null, 'la personne ne lit pas ses codes (même hachés)');
select tests.clear_authentication();

select is((select count(*)::int from public.mfa_recovery_codes where user_id = '00000000-0000-0000-0000-0000000a0001' and replaced_at is null and used_at is null), 10,
  'dix codes valables : la nouvelle série');
select is((select count(*)::int from public.mfa_recovery_codes where user_id = '00000000-0000-0000-0000-0000000a0001' and replaced_at is not null), 10,
  'l''ancienne série est datée « remplacée », pas effacée');

-- ---------------------------------------------------------------------------
-- 4. auth_user_id_by_email : la clé secrète seulement
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.auth_user_id_by_email(text)', 'execute'), false,
  'un compte de l''application ne peut pas chercher un compte par courriel');
select is(has_function_privilege('anon', 'public.auth_user_id_by_email(text)', 'execute'), false,
  'non connecté : non plus');
set local role service_role;
select is(public.auth_user_id_by_email(' Nouvelle@Test.Local '), '00000000-0000-0000-0000-0000000a0001'::uuid,
  'la clé secrète retrouve le compte d''un courriel (majuscules et espaces ignorées)');
reset role;

select * from finish();
rollback;
