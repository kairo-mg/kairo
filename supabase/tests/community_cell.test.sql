-- V02-01 · Décision 24 : la cellule d'une communauté (où vivent ses comptes), et ses églises dans la même cellule.
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
-- Les données de test sont créées ici et annulées à la fin (rollback) : le test ne dépend pas de seed.sql.
--
-- Codes d'erreur : 23502 = valeur obligatoire manquante ; 23503 = clé étrangère non respectée.
begin;
select plan(12);

-- Une deuxième cellule, fictive, pour vérifier qu'une église ne peut pas vivre ailleurs que sa communauté
insert into kairo.cells (id, region, label) values
  ('00000000-0000-0000-0000-00000000ce11', 'eu-test', 'Europe (test)');

-- ---------------------------------------------------------------------------
-- 1. La cellule d'une communauté est obligatoire, sans valeur par défaut
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into kairo.communities (slug, name) values ('sans-cellule', 'Sans cellule') $$,
  '23502', null, 'une communauté sans cellule est refusée (pas de région choisie en silence)'
);
select lives_ok(
  $$ insert into kairo.communities (id, slug, name, cell_id)
     select '00000000-0000-0000-0000-0000000000c1', 'cellule-ca', 'Au Canada', id from kairo.cells where region = 'ca-central' $$,
  'une communauté avec sa cellule est acceptée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, cell_id) values ('cellule-inconnue', 'X', '00000000-0000-0000-0000-000000000bad') $$,
  '23503', null, 'une cellule qui n''existe pas est refusée'
);

-- ---------------------------------------------------------------------------
-- 2. Une église vit dans la cellule de sa communauté
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000c1', id,
            'meme-cellule', 'Même cellule', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
     from kairo.cells where region = 'ca-central' $$,
  'une église dans la cellule de sa communauté est acceptée'
);
select throws_ok(
  $$ insert into kairo.churches (community_id, cell_id, slug, name, city, country, locale, timezone, currency)
     values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000ce11',
             'autre-cellule', 'Autre cellule', 'Ville', 'FR', 'fr', 'Europe/Paris', 'EUR') $$,
  '23503', null, 'une église dans une autre cellule que sa communauté est refusée'
);
select throws_ok(
  $$ update kairo.churches set cell_id = '00000000-0000-0000-0000-00000000ce11' where id = '00000000-0000-0000-0000-0000000000e1' $$,
  '23503', null, 'déplacer une église seule vers une autre cellule est refusé'
);
select throws_ok(
  $$ update kairo.communities set cell_id = '00000000-0000-0000-0000-00000000ce11' where id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23503', null, 'changer la cellule d''une communauté qui a des églises est refusé (un déménagement est une procédure)'
);
select lives_ok(
  $$ insert into kairo.communities (id, slug, name, cell_id)
     values ('00000000-0000-0000-0000-0000000000c2', 'cellule-eu', 'En Europe', '00000000-0000-0000-0000-00000000ce11') $$,
  'une communauté peut vivre dans une autre cellule'
);
select lives_ok(
  $$ insert into kairo.churches (community_id, cell_id, slug, name, city, country, locale, timezone, currency)
     values ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000ce11',
             'eglise-eu', 'Église en Europe', 'Ville', 'FR', 'fr', 'Europe/Paris', 'EUR') $$,
  'ses églises vivent alors dans cette cellule'
);

-- ---------------------------------------------------------------------------
-- 3. La fonction publique renvoie la région de la cellule, jamais son identifiant ni son adresse
-- ---------------------------------------------------------------------------
insert into kairo.community_domains (community_id, host, is_primary) values
  ('00000000-0000-0000-0000-0000000000c1', 'cellule-ca.localhost', true),
  ('00000000-0000-0000-0000-0000000000c2', 'cellule-eu.localhost', true);

set local role anon;
select is(
  (select cell from public.get_community_theme('cellule-ca.localhost')),
  'ca-central',
  'la fonction renvoie la région de la cellule (Canada)'
);
select is(
  (select cell from public.get_community_theme('cellule-eu.localhost')),
  'eu-test',
  'la fonction renvoie la région de la cellule (Europe)'
);
select throws_ok($$ select cell_id from kairo.communities $$, '42501', null, 'anon ne lit pas la table des communautés');
reset role;

select * from finish();
rollback;
