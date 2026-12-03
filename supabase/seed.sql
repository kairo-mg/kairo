-- Données de test, fictives (jamais de vraies personnes). Chargées par `pnpm db:reset`, en local seulement.
-- Décision 21 : rien de ce qui est propre à une église n'est écrit dans le code ; tout vient d'ici.
--
-- Ce fichier ne sème que ce qui existe déjà. Les tribus, départements, catégories de dons et liens du direct
-- sont semés avec leurs tables (V03-10, V07-01, V06-11), pas ici.
--
-- Identifiants fixes et lisibles, pour pouvoir y faire référence dans les tests et les fiches :
--   0a…01 / 0a…02 = communautés    0c…01 / 0c…02 = églises    0e…01 à 0e…04 = territoires
--   ab… = comptes (auth.users)    ad… = personnes    ae… = appartenances

-- ---------------------------------------------------------------------------
-- Communautés
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name, status, logo_path, primary_color, default_locale, theme, cell_id) values
  -- Vases d'honneur : couleur principale de la charte (valeur web). Le logo est celui de la maquette, en
  -- attendant le vrai : un fichier dans le compartiment « branding » (supabase/storage/branding).
  ('0a000000-0000-4000-8000-000000000001', 'vdh', 'Vases d''honneur', 'active',
   'communities/0a000000-0000-4000-8000-000000000001/logo.png', '#006C69', 'fr',
   -- Le thème (V01-20). Depuis le 3 décembre 2026 (décision 31, Melki) : les couleurs de la PLANCHE v1.6, telles que
   -- ses références les montrent (docs/design/reference : vert et doré de la charte, le reste de la planche). La charte
   -- (docs/design/CHARTE-VASES-D-HONNEUR.md) attend : fond gris clair « surface-page », lignes « line », cartes sans
   -- bordure (« card-line » = blanc), texte #14201F et #566462, gris des onglets #E7EDEB, rouge #B3202C, vert foncé
   -- #0B4F4A. brand-primary reste dans primary_color (une seule source). Les six accents de la charte, dans son ordre.
   -- Les contrastes sont vérifiés par community.integration.test.ts.
   '{
     "brand-primary-light": "#128C7E", "brand-primary-dark": "#0B4F4A", "brand-secondary": "#CEAD1E",
     "surface": "#FFFFFF", "surface-muted": "#E7EDEB", "text-body": "#566462", "text-strong": "#14201F",
     "surface-page": "#F3F6F5", "line": "#DDE5E3", "card-line": "#FFFFFF",
     "success": "#006C69", "danger": "#B3202C", "info": "#527EDB", "warning": "#FFCC00",
     "accent-1": "#B01E29", "accent-2": "#E60065", "accent-3": "#009ADE",
     "accent-4": "#06A7B5", "accent-5": "#EC8001", "accent-6": "#B1C431",
     "font-heading": "montserrat", "font-body": "montserrat"
   }',
   -- Décision 24 : la cellule de la communauté, où vivent ses comptes ; ses églises doivent être dans la même
   (select id from kairo.cells where region = 'ca-central')),
  -- Une seconde communauté fictive, avec une autre couleur et sans logo : « deux communautés, deux apparences ».
  ('0a000000-0000-4000-8000-000000000002', 'eglise-test', 'Église test', 'active',
   -- Quelques rôles de couleur (fictifs) pour exercer le mécanisme du thème ; les autres prennent les valeurs par défaut.
   -- La police du système (V01-20) : deux communautés, deux apparences, jusque dans la typographie.
   null, '#5B2A86', 'fr',
   '{"brand-secondary": "#E6B800", "surface-muted": "#EFE9F5", "accent-1": "#2A9D8F", "font-heading": "system", "font-body": "system"}',
   (select id from kairo.cells where region = 'ca-central'));

-- ---------------------------------------------------------------------------
-- Domaines : en local, *.localhost se résout sans configuration (V01-09)
-- ---------------------------------------------------------------------------
insert into kairo.community_domains (community_id, host, is_primary, dns_status) values
  ('0a000000-0000-4000-8000-000000000001', 'vdh.localhost', true, 'verified'),
  ('0a000000-0000-4000-8000-000000000002', 'eglise-test.localhost', true, 'verified');

-- ---------------------------------------------------------------------------
-- Territoires de Vases d'honneur : Mondial -> Amérique du Nord -> Canada -> Québec
-- ---------------------------------------------------------------------------
insert into public.territories (id, community_id, parent_id, name, level) values
  ('0e000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', null,                                   'Mondial',          'monde'),
  ('0e000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-000000000001', 'Amérique du Nord', 'continent'),
  ('0e000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-000000000002', 'Canada',           'pays'),
  ('0e000000-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-000000000003', 'Québec',           'province');

-- ---------------------------------------------------------------------------
-- Églises : fuseau et devise viennent d'ici (aucune valeur par défaut en base).
-- Leurs réglages (church_settings) sont créés automatiquement par la base, avec les valeurs par défaut :
-- conservation des notes à 5 ans, seuil d'absence à 2.
-- ---------------------------------------------------------------------------
insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '0c000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-000000000004',
       id, 'saint-hyacinthe', 'Vases d''honneur Saint-Hyacinthe', 'Saint-Hyacinthe', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central';

insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '0c000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000002', null,
       id, 'eglise-test', 'Église test', 'Ville test', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central';

-- ---------------------------------------------------------------------------
-- Tribus et départements de Saint-Hyacinthe (V03-10, décision 21), fictifs. Avant les rôles : le responsable de
-- département (departement@) a pour périmètre « Chantres (fictif) » (df…01), et la base vérifie que ce groupe existe.
-- ---------------------------------------------------------------------------
insert into public.tribes (id, community_id, church_id, name) values
  ('d1000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Tribu 1'),
  ('d1000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Tribu 2'),
  ('d1000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Tribu 3');

insert into public.departments (id, community_id, church_id, name) values
  ('df000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Chantres (fictif)'),
  ('df000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Communication (fictif)'),
  ('df000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Assainissement (fictif)');

-- ---------------------------------------------------------------------------
-- Comptes de test (Supabase Auth), fictifs, en local seulement (V02-01).
-- L'inscription libre est fermée (décision 19, enable_signup = false) : les comptes de test sont créés ici.
-- Mot de passe connu de tous, pour les tests seulement : il ne protège rien (aucune donnée réelle en local).
-- Les personnes, appartenances et rôles qui vont avec arrivent avec V02-02 (persons, memberships, member_roles).
--   ab…01 = connexion@test.local : sert au test d'intégration des sessions (packages/core/src/session.integration.test.ts)
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'connexion@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
  '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000000-0000-4000-8000-0000000000a1', 'ab000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000001',
  '{"sub": "ab000000-0000-4000-8000-000000000001", "email": "connexion@test.local", "email_verified": true}',
  'email', now(), now(), now()
);

-- ---------------------------------------------------------------------------
-- Personnes et appartenances (V02-02), fictives.
--   ad…01 = la fiche de connexion@test.local, membre de Saint-Hyacinthe (son église d'origine), sans rôle.
-- Les personnes « une par rôle » sont plus bas (V02-05).
-- ---------------------------------------------------------------------------
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000001',
   'Fidèle', 'Connexion', 'connexion@test.local');

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Une personne par rôle (V02-05, tests d'isolation), fictives. Même mot de passe de test que connexion@test.local.
--   n° | compte                       | église           | rôle
--   02 | pasteur@test.local           | Saint-Hyacinthe  | pasteur PRINCIPAL (is_lead)
--   03 | adjoint@test.local           | Saint-Hyacinthe  | pasteur adjoint
--   04 | superadmin@test.local        | Saint-Hyacinthe  | super admin
--   05 | tresorier@test.local         | Saint-Hyacinthe  | trésorier
--   06 | accueil@test.local           | Saint-Hyacinthe  | accueil
--   07 | departement@test.local       | Saint-Hyacinthe  | responsable de département (périmètre fictif df…01 : les
--      |                              |                  | départements arrivent en 0.3.0)
--   08 | media@test.local             | Saint-Hyacinthe  | média
--   09 | fidele@test.local            | Saint-Hyacinthe  | aucun rôle
--   0a | superadmin-test@test.local   | Église test      | super admin
--   0b | fidele-test@test.local       | Église test      | aucun rôle
-- Identifiants : ab…nn = compte, ad…nn = personne, ae…nn = appartenance, af…nn = rôle.
-- Le responsable de tribu viendra avec les tribus (0.3.0).
-- ---------------------------------------------------------------------------
create temporary table comptes_de_test (n text, email text, prenom text, eglise text, role public.app_role, scope_type text, scope_id uuid, is_lead boolean) on commit drop;
insert into comptes_de_test values
  ('02', 'pasteur@test.local',         'Pasteur',     'sh',   'pastor',      'church',     null, true),
  ('03', 'adjoint@test.local',         'Adjoint',     'sh',   'pastor',      'church',     null, false),
  ('04', 'superadmin@test.local',      'Superadmin',  'sh',   'super_admin', 'church',     null, false),
  ('05', 'tresorier@test.local',       'Trésorier',   'sh',   'treasurer',   'church',     null, false),
  ('06', 'accueil@test.local',         'Accueil',     'sh',   'welcome',     'church',     null, false),
  ('07', 'departement@test.local',     'Département', 'sh',   'dept_leader', 'department', 'df000000-0000-4000-8000-000000000001', false),
  ('08', 'media@test.local',           'Média',       'sh',   'media',       'church',     null, false),
  ('09', 'fidele@test.local',          'Fidèle',      'sh',   null,          null,         null, false),
  ('0a', 'superadmin-test@test.local', 'Superadmin',  'test', 'super_admin', 'church',     null, false),
  ('0b', 'fidele-test@test.local',     'Fidèle',      'test', null,          null,         null, false);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', ('ab000000-0000-4000-8000-0000000000' || n)::uuid, 'authenticated', 'authenticated',
       email, extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
       '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
from comptes_de_test;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select ('ab000000-0000-4000-8000-0000000001' || n)::uuid, ('ab000000-0000-4000-8000-0000000000' || n)::uuid,
       'ab000000-0000-4000-8000-0000000000' || n,
       jsonb_build_object('sub', 'ab000000-0000-4000-8000-0000000000' || n, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from comptes_de_test;

insert into public.persons (id, community_id, user_id, first_name, last_name, email)
select ('ad000000-0000-4000-8000-0000000000' || n)::uuid,
       case eglise when 'sh' then '0a000000-0000-4000-8000-000000000001' else '0a000000-0000-4000-8000-000000000002' end::uuid,
       ('ab000000-0000-4000-8000-0000000000' || n)::uuid, prenom, 'Test', email
from comptes_de_test;

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church)
select ('ae000000-0000-4000-8000-0000000000' || n)::uuid,
       case eglise when 'sh' then '0a000000-0000-4000-8000-000000000001' else '0a000000-0000-4000-8000-000000000002' end::uuid,
       case eglise when 'sh' then '0c000000-0000-4000-8000-000000000001' else '0c000000-0000-4000-8000-000000000002' end::uuid,
       ('ad000000-0000-4000-8000-0000000000' || n)::uuid, 'member', true
from comptes_de_test;

insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
select ('af000000-0000-4000-8000-0000000000' || n)::uuid,
       case eglise when 'sh' then '0a000000-0000-4000-8000-000000000001' else '0a000000-0000-4000-8000-000000000002' end::uuid,
       case eglise when 'sh' then '0c000000-0000-4000-8000-000000000001' else '0c000000-0000-4000-8000-000000000002' end::uuid,
       ('ae000000-0000-4000-8000-0000000000' || n)::uuid, role, scope_type, scope_id, is_lead
from comptes_de_test
where role is not null;

-- ---------------------------------------------------------------------------
-- Double authentification des comptes de test de l'administration (V02-11) : toute l'administration exige aal2.
-- Une clé TOTP FICTIVE, connue de tous, en local seulement : les tests de parcours calculent le code comme le ferait
-- le téléphone (apps/web/e2e/totp.ts). Elle ne protège rien, comme le mot de passe de test.
-- Les fidèles (fidele@, fidele-test@, connexion@) n'en ont pas : ils se connectent par code envoyé par courriel.
-- ---------------------------------------------------------------------------
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
select ('ab000000-0000-4000-8000-0000000002' || n)::uuid, ('ab000000-0000-4000-8000-0000000000' || n)::uuid,
       'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR'
from unnest(array['02', '03', '04', '05', '06', '07', '08', '0a']) as n;

-- ---------------------------------------------------------------------------
-- V02-13 · Une personne qui administre DEUX églises de la même communauté, pour le choix de l'église active.
--   0c…03 = Vases d'honneur Montréal (fictive : la planche l'annonce « après le pilote »), même communauté et cellule
--   multi@test.local : média à Saint-Hyacinthe, super admin à Montréal. Ses droits suivent l'église choisie.
-- Identifiants à part (ab000001…, ad000001…, ae000001…, af000001…) : les tests qui comptent les personnes « une par
-- rôle » filtrent sur ad000000-% et ne la voient pas.
-- ---------------------------------------------------------------------------
insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '0c000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-000000000004',
       id, 'montreal', 'Vases d''honneur Montréal', 'Montréal', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central';

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000001-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'multi@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000001-0000-4000-8000-000000000101', 'ab000001-0000-4000-8000-000000000001', 'ab000001-0000-4000-8000-000000000001',
  '{"sub": "ab000001-0000-4000-8000-000000000001", "email": "multi@test.local", "email_verified": true}',
  'email', now(), now(), now()
);

insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000001-0000-4000-8000-000000000201', 'ab000001-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');

insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000001-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000001-0000-4000-8000-000000000001',
   'Multi', 'Test', 'multi@test.local');

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000001-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000001-0000-4000-8000-000000000001', 'member', true),
  ('ae000001-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000001-0000-4000-8000-000000000001', 'member', false);

insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000001-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000001-0000-4000-8000-000000000001', 'media', 'church', null, false),
  ('af000001-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000001-0000-4000-8000-000000000002', 'super_admin', 'church', null, false);

-- ---------------------------------------------------------------------------
-- V02-16 · Un compte pour le test des appareils : « déconnecter tous les autres appareils » ne doit pas couper les
-- sessions des autres tests, qui tournent en parallèle sur les comptes partagés. Accueil à Montréal (0c…03).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000001-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
  'appareils@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000001-0000-4000-8000-000000000102', 'ab000001-0000-4000-8000-000000000002', 'ab000001-0000-4000-8000-000000000002',
  '{"sub": "ab000001-0000-4000-8000-000000000002", "email": "appareils@test.local", "email_verified": true}',
  'email', now(), now(), now()
);

insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000001-0000-4000-8000-000000000202', 'ab000001-0000-4000-8000-000000000002',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');

insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000001-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'ab000001-0000-4000-8000-000000000002',
   'Appareils', 'Test', 'appareils@test.local');

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000001-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000001-0000-4000-8000-000000000002', 'member', true);

insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000001-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000001-0000-4000-8000-000000000003', 'welcome', 'church', null, false);

-- ---------------------------------------------------------------------------
-- V03-10 · Un responsable de tribu, et des membres dans deux tribus, pour l'isolation par tribu (in_scope) :
--   tribu@test.local : responsable de « Tribu 1 » ; fidele@ est dans « Tribu 1 », media@ dans « Tribu 2 ».
-- Identifiants à part (…000001-) : les tests qui comptent les personnes « une par rôle » ne le voient pas.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000001-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
  'tribu@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000001-0000-4000-8000-000000000103', 'ab000001-0000-4000-8000-000000000003', 'ab000001-0000-4000-8000-000000000003',
  '{"sub": "ab000001-0000-4000-8000-000000000003", "email": "tribu@test.local", "email_verified": true}',
  'email', now(), now(), now()
);

insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000001-0000-4000-8000-000000000203', 'ab000001-0000-4000-8000-000000000003',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');

insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000001-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', 'ab000001-0000-4000-8000-000000000003',
   'Tribu', 'Test', 'tribu@test.local');

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000001-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000001-0000-4000-8000-000000000003', 'member', true);

insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000001-0000-4000-8000-000000000004', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000001-0000-4000-8000-000000000004', 'tribe_leader', 'tribe', 'd1000000-0000-4000-8000-000000000001', false);

insert into public.group_members (id, community_id, church_id, membership_id, group_type, group_id, status) values
  ('a6000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000009', 'tribe', 'd1000000-0000-4000-8000-000000000001', 'active'),
  ('a6000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000000-0000-4000-8000-000000000008', 'tribe', 'd1000000-0000-4000-8000-000000000002', 'active'),
  ('a6000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000001-0000-4000-8000-000000000004', 'tribe', 'd1000000-0000-4000-8000-000000000001', 'active');

-- ---------------------------------------------------------------------------
-- V03-13 · Les modules de Vases d'honneur (comme la planche « Accès et modules ») : tous actifs, sauf les anniversaires.
-- La série de présences est active depuis le lot 25 (la lampe de l'accueil, planche « accueil » ; démonstration 2).
-- Église test : aucun module.
-- ---------------------------------------------------------------------------
insert into kairo.community_modules (community_id, module_key, enabled)
select '0a000000-0000-4000-8000-000000000001', cle, cle <> 'birthdays'
from unnest(array['presences', 'pastoral_care', 'donations', 'live', 'announcements', 'agenda', 'birthdays', 'streak']) as cle;

-- ---------------------------------------------------------------------------
-- V03-05 · Un foyer fictif : fidele@test.local (ad…09) et son enfant « Enfant Test » (7 ans, sans compte), inscrit avec
-- le consentement du parent.
-- ---------------------------------------------------------------------------
insert into public.persons (id, community_id, user_id, first_name, last_name, birth_date) values
  ('ad000002-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', null, 'Enfant', 'Test',
   (current_date - interval '7 years')::date);

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, consent_version, consent_at,
                                consent_by_person_id) values
  ('ae000002-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000002-0000-4000-8000-000000000001', 'child', true, 'v1', now(), 'ad000000-0000-4000-8000-000000000009');

insert into public.households (id, community_id, church_id, responsible_person_id) values
  ('a7000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000009');

insert into public.household_members (id, community_id, church_id, household_id, person_id, relation, parental_consent_at) values
  ('a8000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a7000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000009', 'responsible', null),
  ('a8000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'a7000000-0000-4000-8000-000000000001', 'ad000002-0000-4000-8000-000000000001', 'child', now());

-- V05-02 · Notification de démonstration fictive ; date ancienne pour isoler les tests du job.
insert into public.absence_alerts(id,community_id,church_id,membership_id,for_person_id,weeks_absent,created_for_date,status)
values('e1400000-0000-4000-8000-000000000010','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001',
  'ae000000-0000-4000-8000-000000000009','ad000001-0000-4000-8000-000000000003',2,'2000-01-02','done');

-- ---------------------------------------------------------------------------
-- V06-01 · Deux fidèles fictifs réservés au test de parcours de l'accueil (e2e/accueil.spec.ts), un par appareil (ordinateur,
-- iPhone) : membres de Saint-Hyacinthe, sans rôle ni tribu. Un compte par test, parce qu'un nouveau code de connexion remplace le précédent et qu'un même
-- compte ne reçoit pas deux codes en moins d'une minute : deux tests en parallèle sur un même compte se gênent.
--   ab000003…01 et …02 = comptes, ad000003…01 et …02 = personnes, ae000003…01 et …02 = appartenances
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000003-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'accueil-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
  '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000003-0000-4000-8000-0000000000a1', 'ab000003-0000-4000-8000-000000000001', 'ab000003-0000-4000-8000-000000000001',
  '{"sub": "ab000003-0000-4000-8000-000000000001", "email": "accueil-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000003-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
  'accueil-mobile@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(),
  '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000003-0000-4000-8000-0000000000a2', 'ab000003-0000-4000-8000-000000000002', 'ab000003-0000-4000-8000-000000000002',
  '{"sub": "ab000003-0000-4000-8000-000000000002", "email": "accueil-mobile@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000003-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000003-0000-4000-8000-000000000001',
   'Lecteur', 'Test', 'accueil-fidele@test.local'),
  ('ad000003-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'ab000003-0000-4000-8000-000000000002',
   'Lectrice', 'Mobile', 'accueil-mobile@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000003-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000003-0000-4000-8000-000000000001', 'member', true),
  ('ae000003-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000003-0000-4000-8000-000000000002', 'member', true);

-- ---------------------------------------------------------------------------
-- V06-04, V06-05 · Un message fictif envoyé par le pasteur (ad…02) aux deux fidèles du test de l'accueil, avec leur
-- notification : la cloche de l'accueil a quelque chose à montrer. L'envoi réel (liste figée, file) arrive au lot 21.
-- ---------------------------------------------------------------------------
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status, sent_at) values
  ('a1000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000002', 'Repas communautaire (fictif)',
   'Un repas est prévu après le culte de dimanche. Message de test, fictif.',
   '{"cible": {"type": "church"}}', array['app'], 'sent', now() - interval '1 hour');
insert into public.message_recipients (community_id, church_id, message_id, person_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   'ad000003-0000-4000-8000-000000000001'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001',
   'ad000003-0000-4000-8000-000000000002');
insert into public.notifications (community_id, church_id, person_id, kind, message_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000003-0000-4000-8000-000000000001',
   'message', 'a1000000-0000-4000-8000-000000000001'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000003-0000-4000-8000-000000000002',
   'message', 'a1000000-0000-4000-8000-000000000001');

-- ---------------------------------------------------------------------------
-- Lot 22 · Des comptes fictifs pour les parcours du direct et des annonces, à l'écart des autres tests :
--   direct-media@test.local  | Montréal (0c…03)        | équipe média : « On est en direct » (double authentification)
--   direct-fidele@test.local | Montréal (0c…03)        | fidèle : reçoit la notification, ouvre la page Direct
--   annonces-fidele@test.local | Saint-Hyacinthe, Tribu 3 | fidèle : reçoit le message du pasteur sur l'accueil
-- Le direct notifie TOUTE l'église : à Montréal, il ne touche aucun compte des tests de Saint-Hyacinthe (la cloche de
-- l'accueil compte ses notifications). Les liens du direct restent vides (décision 21) : le test les saisit.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', ('ab000004-0000-4000-8000-00000000000' || n)::uuid, 'authenticated',
       'authenticated', email, extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
       '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
from (values ('1', 'direct-media@test.local'), ('2', 'direct-fidele@test.local'), ('3', 'annonces-fidele@test.local'))
  as v (n, email);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select ('ab000004-0000-4000-8000-0000000000a' || n)::uuid, ('ab000004-0000-4000-8000-00000000000' || n)::uuid,
       ('ab000004-0000-4000-8000-00000000000' || n),
       jsonb_build_object('sub', 'ab000004-0000-4000-8000-00000000000' || n, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from (values ('1', 'direct-media@test.local'), ('2', 'direct-fidele@test.local'), ('3', 'annonces-fidele@test.local'))
  as v (n, email);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000004-0000-4000-8000-000000000201', 'ab000004-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000004-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000004-0000-4000-8000-000000000001',
   'Média', 'Montréal', 'direct-media@test.local'),
  ('ad000004-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'ab000004-0000-4000-8000-000000000002',
   'Spectateur', 'Test', 'direct-fidele@test.local'),
  ('ad000004-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', 'ab000004-0000-4000-8000-000000000003',
   'Annonce', 'Test', 'annonces-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000004-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000004-0000-4000-8000-000000000001', 'member', true),
  ('ae000004-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000004-0000-4000-8000-000000000002', 'member', true),
  ('ae000004-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000004-0000-4000-8000-000000000003', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000004-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000004-0000-4000-8000-000000000001', 'media', 'church', null, false);
insert into public.group_members (id, community_id, church_id, membership_id, group_type, group_id, status) values
  ('a6000004-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ae000004-0000-4000-8000-000000000003', 'tribe', 'd1000000-0000-4000-8000-000000000003', 'active');

-- ---------------------------------------------------------------------------
-- Lot 23 · L'agenda : agenda-fidele@test.local (Montréal, 0c…03) et trois programmes fictifs pour toute l'église de
-- Montréal, datés à partir du jour de la remise à zéro (dans 2 jours, 4 jours et 40 jours, heure de l'église). À
-- Montréal : ils n'apparaissent dans aucun test de Saint-Hyacinthe (pointage, accueil, cultes).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab00000f-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'agenda-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab00000f-0000-4000-8000-0000000000a1', 'ab00000f-0000-4000-8000-000000000001', 'ab00000f-0000-4000-8000-000000000001',
  '{"sub": "ab00000f-0000-4000-8000-000000000001", "email": "agenda-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad00000f-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab00000f-0000-4000-8000-000000000001',
   'Agenda', 'Test', 'agenda-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae00000f-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad00000f-0000-4000-8000-000000000001', 'member', true);

insert into public.service_types (id, community_id, church_id, name) values
  ('a7000005-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'Culte (fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location)
select ('a7100005-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000003', 'a7000005-0000-4000-8000-000000000001', titre,
       ((now() at time zone 'America/Toronto')::date + jours) + heure, duree, 'church', 'Salle principale (fictive)'
from (values ('1', 'Culte de célébration (fictif)', 2, time '10:00', 90),
             ('2', 'Soirée de prière (fictif)', 4, time '19:00', 120),
             ('3', 'Culte de fin de mois (fictif)', 40, time '10:00', 90)) as v (n, titre, jours, heure, duree);
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, location)
select ('a7200005-0000-4000-8000-00000000000' || right(s.id::text, 1))::uuid, s.community_id, s.church_id, s.id,
       s.service_type_id, s.title, s.local_start at time zone 'America/Toronto',
       (s.local_start + make_interval(mins => s.duration_minutes)) at time zone 'America/Toronto',
       s.local_start at time zone 'America/Toronto', s.audience, s.location
from public.service_schedules s where s.id::text like 'a7100005-%';

-- ---------------------------------------------------------------------------
-- Lot 24 · Notifications et application installable : notif-fidele@test.local (Montréal, 0c…03), un compte à part pour
-- le test de parcours (il change ses préférences et enregistre un appareil fictif).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000010-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'notif-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000010-0000-4000-8000-0000000000a1', 'ab000010-0000-4000-8000-000000000001', 'ab000010-0000-4000-8000-000000000001',
  '{"sub": "ab000010-0000-4000-8000-000000000001", "email": "notif-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000010-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000010-0000-4000-8000-000000000001',
   'Notification', 'Test', 'notif-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000010-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000010-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Lot 25 · Carte de membre et série : serie-fidele@test.local (« Lumière Test », Montréal, 0c…03), arrivée il y a
-- 8 mois, dans la « Tribu Nord (fictive) ». Huit cultes du dimanche passés à Montréal (les 8 dimanches avant la
-- semaine de la remise à zéro, heure de l'église) : présente aux dimanches 8 à 5 et 3 à 1, absente au 4e.
-- Série attendue : 3 semaines (lampe éteinte : rien cette semaine), record : 4 semaines.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000011-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'serie-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000011-0000-4000-8000-0000000000a1', 'ab000011-0000-4000-8000-000000000001', 'ab000011-0000-4000-8000-000000000001',
  '{"sub": "ab000011-0000-4000-8000-000000000001", "email": "serie-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000011-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000011-0000-4000-8000-000000000001',
   'Lumière', 'Test', 'serie-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at) values
  ('ae000011-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000011-0000-4000-8000-000000000001', 'assembly', true, now() - interval '8 months');
insert into public.tribes (id, community_id, church_id, name) values
  ('d1000011-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'Tribu Nord (fictive)');
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'ae000011-0000-4000-8000-000000000001',
   'tribe', 'd1000011-0000-4000-8000-000000000001', 'active');

insert into public.service_types (id, community_id, church_id, name) values
  ('a7000011-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'Culte passé (fictif)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location)
values ('a7100011-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001',
        '0c000000-0000-4000-8000-000000000003', 'a7000011-0000-4000-8000-000000000001', 'Culte du dimanche (fictif)',
        (select d + ((7 - extract(isodow from d)::integer) % 7) - 56 from (select (now() at time zone 'America/Toronto')::date d) t)
          + time '10:00', 90, 'church', 'Salle principale (fictive)');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, location)
select ('a7200011-0000-4000-8000-00000000000' || k)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000003', 'a7100011-0000-4000-8000-000000000001',
       'a7000011-0000-4000-8000-000000000001', 'Culte du dimanche (fictif)',
       (dimanche + time '10:00') at time zone 'America/Toronto', (dimanche + time '11:30') at time zone 'America/Toronto',
       (dimanche + time '10:00') at time zone 'America/Toronto', 'church', 'Salle principale (fictive)'
from (select k, d + ((7 - extract(isodow from d)::integer) % 7) - 7 * k as dimanche
      from (select (now() at time zone 'America/Toronto')::date d) t, generate_series(1, 8) k) v;
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       ('a7200011-0000-4000-8000-00000000000' || k)::uuid, 'ad000011-0000-4000-8000-000000000001', 'manual', false
from generate_series(1, 8) k where k <> 4;

-- ---------------------------------------------------------------------------
-- Lot 26 · « Moi » : moi-fidele@test.local (« Espérance Test », Montréal, assemblée, dans « Tribu Nord (fictive) »)
-- pour le parcours, les enregistrés et la fiche ; suppression-fidele@test.local (« Partante Test », Montréal) qui
-- supprime son compte dans le test de parcours (une base remise à zéro le recrée).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select '00000000-0000-0000-0000-000000000000', id::uuid, 'authenticated', 'authenticated', email,
       extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
       '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
from (values ('ab000012-0000-4000-8000-000000000001', 'moi-fidele@test.local'),
             ('ab000012-0000-4000-8000-000000000002', 'suppression-fidele@test.local')) as v (id, email);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), id::uuid, id, jsonb_build_object('sub', id, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from (values ('ab000012-0000-4000-8000-000000000001', 'moi-fidele@test.local'),
             ('ab000012-0000-4000-8000-000000000002', 'suppression-fidele@test.local')) as v (id, email);
insert into public.persons (id, community_id, user_id, first_name, last_name, email, phone, sex, birth_date) values
  ('ad000012-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000012-0000-4000-8000-000000000001',
   'Espérance', 'Test', 'moi-fidele@test.local', '+1 450 555 0199', 'female', '1990-03-14'),
  ('ad000012-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'ab000012-0000-4000-8000-000000000002',
   'Partante', 'Test', 'suppression-fidele@test.local', null, null, null);
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at) values
  ('ae000012-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000012-0000-4000-8000-000000000001', 'assembly', true, now() - interval '5 months'),
  ('ae000012-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000012-0000-4000-8000-000000000002', 'newcomer', true, now() - interval '1 month');
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'ae000012-0000-4000-8000-000000000001',
   'tribe', 'd1000011-0000-4000-8000-000000000001', 'active');

-- ---------------------------------------------------------------------------
-- Lot 28 · Les dons (décision 21) : les catégories Dîme, Offrande, Missions, Construction et des modes de paiement,
-- à Saint-Hyacinthe. Aucun don : la saisie arrive au lot 29 (V07-04).
-- ---------------------------------------------------------------------------
insert into public.donation_categories (id, community_id, church_id, name, position)
select ('d0c00000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000001', nom, n
from (values (1, 'Dîme'), (2, 'Offrande'), (3, 'Missions'), (4, 'Construction')) as v (n, nom);
insert into public.payment_methods (id, community_id, church_id, name, position)
select ('d0d00000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000001', nom, n
from (values (1, 'Comptant'), (2, 'Chèque'), (3, 'Virement Interac'), (4, 'Carte de débit')) as v (n, nom);


-- ---------------------------------------------------------------------------
-- Lot 29 · La saisie des dons et les exports : dons-tresorier@test.local, trésorier à Montréal (0c…03, double
-- authentification), à l'écart des autres tests ; les catégories et modes de Montréal. Les cultes passés de Montréal
-- (lot 25) servent à saisir des quêtes ; le donateur nominatif est « Lumière Test » (serie-fidele@).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000013-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'dons-tresorier@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000013-0000-4000-8000-0000000000a1', 'ab000013-0000-4000-8000-000000000001', 'ab000013-0000-4000-8000-000000000001',
  '{"sub": "ab000013-0000-4000-8000-000000000001", "email": "dons-tresorier@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000013-0000-4000-8000-000000000201', 'ab000013-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000013-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000013-0000-4000-8000-000000000001',
   'Trésorière', 'Montréal', 'dons-tresorier@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000013-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000013-0000-4000-8000-000000000001', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000013-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000013-0000-4000-8000-000000000001', 'treasurer', 'church', null, false);
insert into public.donation_categories (id, community_id, church_id, name, position)
select ('d0c00013-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000003', nom, n
from (values (1, 'Dîme'), (2, 'Offrande')) as v (n, nom);
insert into public.payment_methods (id, community_id, church_id, name, position)
select ('d0d00013-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000003', nom, n
from (values (1, 'Comptant'), (2, 'Chèque')) as v (n, nom);

-- ---------------------------------------------------------------------------
-- Lot F · Fluidité : fluide-fidele@test.local (« Fluide Test », Montréal), un compte à part pour le test de la barre
-- du bas et des animations (fluidite.spec.ts).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000014-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'fluide-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000014-0000-4000-8000-0000000000a1', 'ab000014-0000-4000-8000-000000000001', 'ab000014-0000-4000-8000-000000000001',
  '{"sub": "ab000014-0000-4000-8000-000000000001", "email": "fluide-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000014-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000014-0000-4000-8000-000000000001',
   'Fluide', 'Test', 'fluide-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000014-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000014-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Lot 30 · Le tableau de bord : tableau-pasteur@test.local, pasteur (pas principal) à Montréal (0c…03), double
-- authentification ; il lit le tableau de bord de Montréal, dont les cultes passés et les présences viennent du lot 25.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000015-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'tableau-pasteur@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000015-0000-4000-8000-0000000000a1', 'ab000015-0000-4000-8000-000000000001', 'ab000015-0000-4000-8000-000000000001',
  '{"sub": "ab000015-0000-4000-8000-000000000001", "email": "tableau-pasteur@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000015-0000-4000-8000-000000000201', 'ab000015-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000015-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000015-0000-4000-8000-000000000001',
   'Pasteur', 'Montréal', 'tableau-pasteur@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000015-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000015-0000-4000-8000-000000000001', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000015-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000015-0000-4000-8000-000000000001', 'pastor', 'church', null, false);

-- ---------------------------------------------------------------------------
-- Lot 33 · « Donner mon avis » (V08-02) : avis-fidele@test.local (« Avis Test », Saint-Hyacinthe), un compte à part pour
-- le test qui envoie un retour (avis.spec.ts) ; superadmin@ le trie.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000016-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'avis-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000016-0000-4000-8000-0000000000a1', 'ab000016-0000-4000-8000-000000000001', 'ab000016-0000-4000-8000-000000000001',
  '{"sub": "ab000016-0000-4000-8000-000000000001", "email": "avis-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000016-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000016-0000-4000-8000-000000000001',
   'Avis', 'Test', 'avis-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000016-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000016-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Lot P4 · Sensation d'application native : natif-fidele@test.local (« Natif Test », Montréal), un compte à part pour
-- natif.spec.ts (transitions, clavier, défilement), sans gêner fluidite.spec.ts qui tourne en même temps.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000017-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'natif-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000017-0000-4000-8000-0000000000a1', 'ab000017-0000-4000-8000-000000000001', 'ab000017-0000-4000-8000-000000000001',
  '{"sub": "ab000017-0000-4000-8000-000000000001", "email": "natif-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000017-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000017-0000-4000-8000-000000000001',
   'Natif', 'Test', 'natif-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000017-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000017-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Lot P3 · Les codes HTTP : sans-eglise@test.local (« Sans Église », Vases d'honneur), une fiche SANS appartenance :
-- l'agenda lui répond « introuvable » (404), avant tout squelette (codes-http.spec.ts).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000018-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'sans-eglise@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000018-0000-4000-8000-0000000000a1', 'ab000018-0000-4000-8000-000000000001', 'ab000018-0000-4000-8000-000000000001',
  '{"sub": "ab000018-0000-4000-8000-000000000001", "email": "sans-eglise@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000018-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000018-0000-4000-8000-000000000001',
   'Sans', 'Église', 'sans-eglise@test.local');

-- ---------------------------------------------------------------------------
-- Lot F2 · Tirer pour actualiser : tirer-fidele@test.local (« Tirer Test », Montréal), un compte à part pour
-- tirer.spec.ts (téléphone Android), sans gêner les autres parcours de l'espace fidèle qui tournent en même temps.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000019-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'tirer-fidele@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000019-0000-4000-8000-0000000000a1', 'ab000019-0000-4000-8000-000000000001', 'ab000019-0000-4000-8000-000000000001',
  '{"sub": "ab000019-0000-4000-8000-000000000001", "email": "tirer-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000019-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000019-0000-4000-8000-000000000001',
   'Tirer', 'Test', 'tirer-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000019-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000019-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Lot H1 · Fiches et foyers modifiables : fiches-pasteur@test.local (pasteur PRINCIPAL de Montréal, lot H2 : il restaure
-- les groupes) et fiches-accueil@test.local (accueil),
-- à Montréal (0c…03), pour fiche-edition.spec.ts. Le parcours crée ses propres fiches : à Montréal, elles ne changent
-- pas les écrans de Saint-Hyacinthe que d'autres parcours capturent (liste des fidèles).
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000020-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'fiches-pasteur@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000020-0000-4000-8000-0000000000a1', 'ab000020-0000-4000-8000-000000000001', 'ab000020-0000-4000-8000-000000000001',
  '{"sub": "ab000020-0000-4000-8000-000000000001", "email": "fiches-pasteur@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000020-0000-4000-8000-0000000000b1', 'ab000020-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000020-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000020-0000-4000-8000-000000000001',
   'Fiches', 'Test', 'fiches-pasteur@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000020-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000020-0000-4000-8000-000000000001', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000020-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000020-0000-4000-8000-000000000001', 'pastor', 'church', null, true);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000021-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'fiches-accueil@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000021-0000-4000-8000-0000000000a1', 'ab000021-0000-4000-8000-000000000001', 'ab000021-0000-4000-8000-000000000001',
  '{"sub": "ab000021-0000-4000-8000-000000000001", "email": "fiches-accueil@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000021-0000-4000-8000-0000000000b1', 'ab000021-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000021-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000021-0000-4000-8000-000000000001',
   'Accueil', 'Test', 'fiches-accueil@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000021-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000021-0000-4000-8000-000000000001', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000021-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000021-0000-4000-8000-000000000001', 'welcome', 'church', null, false);

-- Lot G1 · Une proposition de rôle en attente à Montréal (fictive) : fiches-accueil@ proposée comme trésorière, à
-- décider par fiches-pasteur@ (pasteur principal). Elle apparaît dans la cloche de l'administration (cloche.spec.ts).
insert into public.role_proposals (id, community_id, church_id, membership_id, role, proposed_by_person_id) values
  ('af000022-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000021-0000-4000-8000-000000000001', 'treasurer', 'ad000001-0000-4000-8000-000000000002');

-- ---------------------------------------------------------------------------
-- Lot G2 · « Mon compte » : compte-admin@test.local (accueil à Montréal), un compte à part pour compte.spec.ts, qui
-- change puis remet son mot de passe : aucun autre parcours ne se connecte avec lui.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000023-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'compte-admin@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000023-0000-4000-8000-0000000000a1', 'ab000023-0000-4000-8000-000000000001', 'ab000023-0000-4000-8000-000000000001',
  '{"sub": "ab000023-0000-4000-8000-000000000001", "email": "compte-admin@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000023-0000-4000-8000-0000000000b1', 'ab000023-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000023-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000023-0000-4000-8000-000000000001',
   'Compte', 'Test', 'compte-admin@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000023-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000023-0000-4000-8000-000000000001', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000023-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000023-0000-4000-8000-000000000001', 'welcome', 'church', null, false);

-- ---------------------------------------------------------------------------
-- Lot E4 · Le mot de passe facultatif du fidèle : motdepasse-fidele@test.local (« Motdepasse Test », Montréal), un
-- compte à part pour mot-de-passe.spec.ts (il se crée un mot de passe), sans compte administrateur.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000024-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'motdepasse-fidele@test.local', '', now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000024-0000-4000-8000-0000000000a1', 'ab000024-0000-4000-8000-000000000001', 'ab000024-0000-4000-8000-000000000001',
  '{"sub": "ab000024-0000-4000-8000-000000000001", "email": "motdepasse-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000024-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000024-0000-4000-8000-000000000001',
   'Motdepasse', 'Test', 'motdepasse-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000024-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000024-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- V07-12 · Le mode formation, à Montréal (rien de ce que les autres parcours lisent ne change) :
--   formation-admin@test.local : super admin à Montréal ; il ouvre le mode formation (formation.spec.ts) ;
--   formation-equipe@test.local : membre de Montréal avec un compte, SANS rôle (choix b) ; il est ajouté à l'équipe.
-- L'église de formation n'est PAS créée ici : le parcours l'ouvre comme le ferait le super admin.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000025-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'formation-admin@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000025-0000-4000-8000-0000000000a1', 'ab000025-0000-4000-8000-000000000001', 'ab000025-0000-4000-8000-000000000001',
  '{"sub": "ab000025-0000-4000-8000-000000000001", "email": "formation-admin@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000025-0000-4000-8000-0000000000b1', 'ab000025-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000025-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000025-0000-4000-8000-000000000001',
   'Formation', 'Admin', 'formation-admin@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000025-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000025-0000-4000-8000-000000000001', 'member', true);
insert into public.member_roles (id, community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('af000025-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ae000025-0000-4000-8000-000000000001', 'super_admin', 'church', null, false);
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000026-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'formation-equipe@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000026-0000-4000-8000-0000000000a1', 'ab000026-0000-4000-8000-000000000001', 'ab000026-0000-4000-8000-000000000001',
  '{"sub": "ab000026-0000-4000-8000-000000000001", "email": "formation-equipe@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab000026-0000-4000-8000-0000000000b1', 'ab000026-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000026-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000026-0000-4000-8000-000000000001',
   'Formation', 'Equipe', 'formation-equipe@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000026-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000026-0000-4000-8000-000000000001', 'member', true);

-- ---------------------------------------------------------------------------
-- Visite guidée (hors plan) : visite-fidele@test.local, à Montréal (0c…03), un compte à lui pour e2e/visite.spec.ts
-- (la connexion par code ne supporte pas deux tests en même temps sur un même compte). Sans mot de passe.
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab000027-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'visite-fidele@test.local', '', now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab000027-0000-4000-8000-0000000000a1', 'ab000027-0000-4000-8000-000000000001', 'ab000027-0000-4000-8000-000000000001',
  '{"sub": "ab000027-0000-4000-8000-000000000001", "email": "visite-fidele@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000027-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000027-0000-4000-8000-000000000001',
   'Visite', 'Test', 'visite-fidele@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000027-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad000027-0000-4000-8000-000000000001', 'member', true);
