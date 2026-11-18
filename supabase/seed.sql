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
   -- Le thème de la charte (V01-20), valeurs web : docs/design/CHARTE-VASES-D-HONNEUR.md. brand-primary reste dans
   -- primary_color (une seule source). Les six accents de la charte, dans son ordre : rouge pourpre, rose fuchsia, bleu,
   -- bleu turquoise, orange, vert anis. « success » est le vert VH, pas le vert #32C832 (adaptation 3 de la charte).
   -- Les contrastes sont vérifiés par community.integration.test.ts.
   '{
     "brand-primary-light": "#128C7E", "brand-primary-dark": "#075E54", "brand-secondary": "#CEAD1E",
     "surface": "#FFFFFF", "surface-muted": "#D6D1CE", "text-body": "#6D6E71", "text-strong": "#1D1D1F",
     "success": "#006C69", "danger": "#CD3C14", "info": "#527EDB", "warning": "#FFCC00",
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
-- Les personnes « une par rôle » (pasteur@test.local, tresorier@test.local...) arrivent avec V02-05, qui en a besoin.
-- ---------------------------------------------------------------------------
insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000001',
   'Fidèle', 'Connexion', 'connexion@test.local');

insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
   'ad000000-0000-4000-8000-000000000001', 'member', true);
