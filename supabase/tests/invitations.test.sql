-- V02-09 · Invitations : qui invite, quels rôles, une seule en attente, 72 heures, lecture par le jeton.
-- Sur les données de test (seed.sql) et les aides de _helpers.sql. Comment lancer : pnpm db:reset puis pnpm test:db.
-- Les empreintes de jetons sont calculées ici : encode(sha256('…'), 'hex').
begin;
select plan(35);

-- ---------------------------------------------------------------------------
-- 1. Le super admin de Saint-Hyacinthe invite
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin@test.local');
select lives_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', '  Nouvelle.Accueil@Test.Local ',
       'Nouvelle', 'Accueil', 'welcome', encode(sha256('jeton-accueil'), 'hex')) $$,
  'super admin : invite une personne à l''accueil'
);
select results_eq(
  $$ select email || ' ' || role::text || ' ' || scope_type from public.invitations where token_hash = encode(sha256('jeton-accueil'), 'hex') $$,
  array['nouvelle.accueil@test.local welcome church'],
  'le courriel est mis en minuscules ; rôle et périmètre enregistrés ; le super admin lit ses invitations'
);
select is(
  (select expires_at between now() + interval '71 hours 59 minutes' and now() + interval '72 hours'
   from public.invitations where token_hash = encode(sha256('jeton-accueil'), 'hex')),
  true,
  'l''invitation expire dans 72 heures'
);
select is(
  (select invited_by_person_id from public.invitations where token_hash = encode(sha256('jeton-accueil'), 'hex')),
  'ad000000-0000-4000-8000-000000000004'::uuid,
  'on sait qui a invité (la fiche du super admin)'
);
select lives_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'nouveau.media@test.local',
       'Nouveau', 'Média', 'media', encode(sha256('jeton-media'), 'hex')) $$,
  'super admin : invite au média'
);
select lives_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'second.admin@test.local',
       'Second', 'Admin', 'super_admin', encode(sha256('jeton-admin'), 'hex')) $$,
  'super admin : invite un second super admin (rôle non sensible, décision 21)'
);

-- Décision 21 : jamais un rôle sensible par invitation
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'pastor', encode(sha256('j1'), 'hex')) $$,
  '42501', null, 'super admin : ne peut pas inviter un pasteur (rôle sensible)'
);
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'treasurer', encode(sha256('j2'), 'hex')) $$,
  '42501', null, 'super admin : ne peut pas inviter un trésorier (rôle sensible)'
);
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'tribe_leader', encode(sha256('j3'), 'hex')) $$,
  '42501', null, 'super admin : ne peut pas inviter un responsable de tribu (rôle sensible)'
);
-- Pas dans une autre église
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000002', 'x@test.local', 'X', 'Y', 'welcome', encode(sha256('j4'), 'hex')) $$,
  '42501', null, 'super admin : ne peut pas inviter dans l''Église test'
);

-- Une nouvelle invitation au même courriel révoque l'ancienne : une seule reste valable
select lives_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'nouvelle.accueil@test.local',
       'Nouvelle', 'Accueil', 'welcome', encode(sha256('jeton-accueil-2'), 'hex')) $$,
  'réinviter le même courriel est accepté'
);
select is(
  (select count(*)::int from public.invitations where email = 'nouvelle.accueil@test.local' and used_at is null and revoked_at is null),
  1,
  'une seule invitation en attente par courriel et par église'
);
select is(
  (select revoked_at is not null from public.invitations where token_hash = encode(sha256('jeton-accueil'), 'hex')),
  true,
  'l''ancienne invitation est révoquée'
);

-- Annuler
select lives_ok(
  $$ select public.revoke_invitation((select id from public.invitations where token_hash = encode(sha256('jeton-media'), 'hex'))) $$,
  'super admin : annule une invitation'
);

-- Aucune écriture directe dans la table
select throws_ok(
  $$ update public.invitations set expires_at = now() + interval '10 days' $$,
  '42501', null, 'super admin : ne peut pas allonger une invitation à la main'
);
select throws_ok(
  $$ insert into public.invitations (community_id, church_id, email, first_name, last_name, role, token_hash, expires_at)
     values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'pastor', encode(sha256('j5'), 'hex'), now() + interval '1 hour') $$,
  '42501', null, 'super admin : ne peut pas écrire directement une invitation (et contourner la décision 21)'
);
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Les autres rôles n'invitent pas, et ne lisent pas les invitations
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local', 'aal2');
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'welcome', encode(sha256('j6'), 'hex')) $$,
  '42501', null, 'pasteur : n''invite pas par ce chemin (V02-14 : il attribue les rôles)'
);
select is_empty($$ select 1 from public.invitations $$, 'pasteur : ne lit pas les invitations');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'x@test.local', 'X', 'Y', 'welcome', encode(sha256('j7'), 'hex')) $$,
  '42501', null, 'accueil : n''invite pas'
);
select throws_ok(
  $$ select public.revoke_invitation((select id from public.invitations limit 1)) $$,
  '42501', null, 'accueil : n''annule pas une invitation'
);
select tests.clear_authentication();

select tests.authenticate_as('superadmin-test@test.local');
select is_empty($$ select 1 from public.invitations $$, 'super admin de l''Église test : aucune invitation de Saint-Hyacinthe');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Lire une invitation par son jeton (page d'activation, avant connexion)
-- ---------------------------------------------------------------------------
set local role anon;
select results_eq(
  $$ select email from public.invitation_by_token(encode(sha256('jeton-accueil-2'), 'hex')) $$,
  array['nouvelle.accueil@test.local'],
  'non connecté : une invitation en attente se lit avec son jeton'
);
select is_empty($$ select * from public.invitation_by_token(encode(sha256('jeton-accueil'), 'hex')) $$, 'une invitation révoquée (remplacée) ne se lit plus');
select is_empty($$ select * from public.invitation_by_token(encode(sha256('jeton-media'), 'hex')) $$, 'une invitation annulée ne se lit plus');
select is_empty($$ select * from public.invitation_by_token(encode(sha256('jeton-inconnu'), 'hex')) $$, 'un jeton inconnu ne donne rien');
select throws_ok($$ select * from public.invitations $$, '42501', null, 'non connecté : aucun accès à la table');
reset role;

-- Expirée ou utilisée : plus lisible (on vieillit l'invitation en tant que propriétaire)
update public.invitations set created_at = now() - interval '73 hours', expires_at = now() - interval '1 hour'
where token_hash = encode(sha256('jeton-admin'), 'hex');
update public.invitations set used_at = now() where token_hash = encode(sha256('jeton-accueil-2'), 'hex');
set local role anon;
select is_empty($$ select * from public.invitation_by_token(encode(sha256('jeton-admin'), 'hex')) $$, 'une invitation de plus de 72 heures ne se lit plus');
select is_empty($$ select * from public.invitation_by_token(encode(sha256('jeton-accueil-2'), 'hex')) $$, 'une invitation déjà utilisée ne se lit plus');
reset role;

-- ---------------------------------------------------------------------------
-- 4. Le premier super admin (Kaïro, clé secrète)
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.create_first_invitation(uuid, text, text, text, text)', 'execute'), false,
  'un compte de l''application ne peut pas créer la première invitation');
set local role service_role;
select throws_ok(
  $$ select public.create_first_invitation('0c000000-0000-4000-8000-000000000001', 'premier@test.local', 'Premier', 'Admin', encode(sha256('j8'), 'hex')) $$,
  '23505', null, 'Saint-Hyacinthe a déjà un super admin : la première invitation est refusée'
);
reset role;
-- Une église sans super admin
insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '00000000-0000-0000-0000-00000000c9c9', '0a000000-0000-4000-8000-000000000001', id, 'nouvelle', 'Nouvelle', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central';
set local role service_role;
select lives_ok(
  $$ select public.create_first_invitation('00000000-0000-0000-0000-00000000c9c9', 'premier@test.local', 'Premier', 'Admin', encode(sha256('j9'), 'hex')) $$,
  'une nouvelle église sans super admin : Kaïro invite le premier'
);
reset role;

-- ---------------------------------------------------------------------------
-- 5. admin_churches : les églises que j'administre, avec leur fuseau
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin@test.local');
select results_eq(
  $$ select name || ' | ' || timezone || ' | ' || is_super_admin::text from public.admin_churches('0a000000-0000-4000-8000-000000000001') $$,
  array['Vases d''honneur Saint-Hyacinthe | America/Toronto | true'],
  'super admin : son église, son fuseau, et qu''il y est super admin'
);
select tests.clear_authentication();
select tests.authenticate_as('accueil@test.local');
select results_eq(
  $$ select is_super_admin from public.admin_churches('0a000000-0000-4000-8000-000000000001') $$,
  array[false],
  'accueil : son église, sans être super admin'
);
select tests.clear_authentication();
select tests.authenticate_as('fidele@test.local');
select is_empty($$ select * from public.admin_churches('0a000000-0000-4000-8000-000000000001') $$, 'fidèle : aucune église');
select tests.clear_authentication();
select is(has_function_privilege('anon', 'public.admin_churches(uuid)', 'execute'), false, 'anon ne peut pas l''appeler');

select * from finish();
rollback;
