-- V01-10 · Thème d'une communauté : la validation de la colonne theme, la source unique de brand-primary,
-- et la fonction publique qui renvoie le thème.
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
-- Les données de test sont créées ici et annulées à la fin (rollback) : le test ne dépend pas de seed.sql.
--
-- Codes d'erreur utilisés (voir aussi control_plane.test.sql) :
--   23514 = règle (check) non respectée      42501 = droit refusé
--
-- Ordre du fichier : 1. la colonne et sa validation, 2. la source unique de brand-primary,
-- 3. la fonction de validation, 4. la fonction publique, 5. les rôles de l'API.
begin;

-- Décision 24 : kairo.communities.cell_id est obligatoire, SANS valeur par défaut. Ces tests portent sur autre chose :
-- on pose une valeur par défaut (ca-central) DANS cette transaction seulement ; le rollback final l'efface.
-- Le refus d'une communauté sans cellule est testé dans community_cell.test.sql.
do $$
begin
  execute format(
    'alter table kairo.communities alter column cell_id set default %L::uuid',
    (select id from kairo.cells where region = 'ca-central')
  );
end;
$$;
select plan(35);

-- ---------------------------------------------------------------------------
-- 1. La colonne theme : ce qui est accepté
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into kairo.communities (id, slug, name) values ('00000000-0000-0000-0000-0000000000d1', 'theme-defaut', 'Sans thème') $$,
  'une communauté peut être créée sans thème'
);
select is(
  (select theme from kairo.communities where slug = 'theme-defaut'),
  '{}'::jsonb,
  'le thème par défaut est un objet vide'
);
select lives_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('theme-complet', 'Thème complet', '{
       "brand-primary": "#006C69", "brand-primary-light": "#128C7E", "brand-primary-dark": "#075E54",
       "brand-secondary": "#CEAD1E", "surface": "#FFFFFF", "surface-muted": "#D6D1CE",
       "text-body": "#6D6E71", "text-strong": "#1D1D1F",
       "success": "#006C69", "danger": "#CD3C14", "info": "#527EDB", "warning": "#FFCC00",
       "accent-1": "#B01E29", "accent-2": "#E60065", "accent-3": "#009ADE",
       "accent-4": "#06A7B5", "accent-5": "#EC8001", "accent-6": "#B1C431",
       "surface-page": "#F3F6F5", "line": "#DDE5E3", "card-line": "#FFFFFF"}'::jsonb) $$,
  'un thème avec les vingt et un rôles est accepté (dont surface-page, line, card-line : socle de la planche)'
);
select lives_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('theme-partiel', 'Un seul rôle', '{"brand-secondary": "#cead1e"}') $$,
  'un thème avec un seul rôle est accepté, et les majuscules sont libres'
);

-- ---------------------------------------------------------------------------
-- 1 bis. Ce qui est refusé (code 23514 : la règle communities_theme_valid)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t1', 'T', '["#006C69"]') $$,
  '23514', null, 'un thème qui est une liste est refusé'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t2', 'T', '"#006C69"') $$,
  '23514', null, 'un thème qui est un texte est refusé'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t3', 'T', 'null'::jsonb) $$,
  '23514', null, 'un thème « null » JSON est refusé'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t4', 'T', '{"brand-pink": "#FF00FF"}') $$,
  '23514', null, 'une clé inconnue est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t5', 'T', '{"--brand-secondary": "#CEAD1E"}') $$,
  '23514', null, 'un nom de variable CSS au lieu d''un rôle est refusé (les clés sont les rôles, sans les deux tirets)'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t6', 'T', '{"brand-primary-foreground": "#FFFFFF"}') $$,
  '23514', null, 'le texte du bouton ne se définit pas : il se calcule'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t7', 'T', '{"brand-secondary": 123}') $$,
  '23514', null, 'une valeur qui est un nombre est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t8', 'T', '{"brand-secondary": null}') $$,
  '23514', null, 'une valeur nulle est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t9', 'T', '{"brand-secondary": ["#CEAD1E"]}') $$,
  '23514', null, 'une valeur qui est une liste est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t10', 'T', '{"brand-secondary": "red"}') $$,
  '23514', null, 'un nom de couleur est refusé'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t11', 'T', '{"brand-secondary": "#0A0"}') $$,
  '23514', null, 'une couleur abrégée est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t12', 'T', '{"brand-secondary": "rgb(0,0,0)"}') $$,
  '23514', null, 'une couleur rgb() est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t13', 'T', '{"brand-secondary": "#CEAD1E; background:url(https://exemple.com/x)"}') $$,
  '23514', null, 'du CSS glissé après la couleur est refusé (injection)'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('t14', 'T', '{"brand-secondary": "#CEAD1E}body{display:none"}') $$,
  '23514', null, 'du CSS qui ferme la règle est refusé (injection)'
);
select throws_ok(
  $$ update kairo.communities set theme = '{"surface": "blanc"}' where slug = 'theme-partiel' $$,
  '23514', null, 'une modification vers un thème invalide est refusée aussi'
);

-- ---------------------------------------------------------------------------
-- 2. Une seule source pour brand-primary : primary_color OU theme, jamais les deux
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into kairo.communities (slug, name, primary_color, theme) values ('deux-sources', 'T', '#006C69', '{"brand-primary": "#FF0000"}') $$,
  '23514',
  'new row for relation "communities" violates check constraint "communities_primary_one_source"',
  'primary_color et brand-primary en même temps sont refusés (communities_primary_one_source)'
);
select lives_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('primaire-dans-theme', 'T', '{"brand-primary": "#5B2A86"}') $$,
  'brand-primary dans le thème est accepté quand primary_color est vide'
);
select lives_ok(
  $$ insert into kairo.communities (slug, name, primary_color, theme) values ('primaire-colonne', 'T', '#5B2A86', '{"brand-secondary": "#CEAD1E"}') $$,
  'primary_color avec d''autres rôles dans le thème est accepté'
);
select throws_ok(
  $$ update kairo.communities set theme = '{"brand-primary": "#FF0000"}' where slug = 'primaire-colonne' $$,
  '23514', null, 'ajouter brand-primary au thème d''une communauté qui a primary_color est refusé'
);

-- ---------------------------------------------------------------------------
-- 3. La fonction de validation, directement
-- ---------------------------------------------------------------------------
select is(kairo.is_valid_theme('{}'), true, 'is_valid_theme : un objet vide est valide');
select is(kairo.is_valid_theme('{"danger": "#CD3C14"}'), true, 'is_valid_theme : une couleur valide');
select is(kairo.is_valid_theme(null), false, 'is_valid_theme : le NULL SQL est refusé (jamais « inconnu »)');
select is(kairo.is_valid_theme('[]'), false, 'is_valid_theme : une liste est refusée, sans erreur');
select is(kairo.is_valid_theme('{"danger": "#CD3C14", "x": "#CD3C14"}'), false, 'is_valid_theme : une seule clé inconnue suffit à refuser');

-- ---------------------------------------------------------------------------
-- 4. La fonction publique
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name, status, primary_color, theme) values
  ('00000000-0000-0000-0000-0000000000d2', 'theme-actif', 'Active', 'active', '#5B2A86', '{"brand-secondary": "#E6B800"}'),
  ('00000000-0000-0000-0000-0000000000d3', 'theme-suspendu', 'Suspendue', 'suspended', '#5B2A86', '{"brand-secondary": "#E6B800"}');
insert into kairo.community_domains (community_id, host, is_primary) values
  ('00000000-0000-0000-0000-0000000000d2', 'theme-actif.localhost', true),
  ('00000000-0000-0000-0000-0000000000d3', 'theme-suspendu.localhost', true);

select is(has_function_privilege('anon', 'kairo.is_valid_theme(jsonb)', 'execute'), false, 'anon ne peut pas appeler la fonction de validation');
select is(has_function_privilege('authenticated', 'kairo.is_valid_theme(jsonb)', 'execute'), false, 'authenticated ne peut pas appeler la fonction de validation');

-- ---------------------------------------------------------------------------
-- 5. Rôle anonyme : il lit le thème par la fonction, jamais par la table
-- ---------------------------------------------------------------------------
set local role anon;

select is(
  (select theme ->> 'brand-secondary' from public.get_community_theme('theme-actif.localhost')),
  '#E6B800',
  'la fonction renvoie le thème d''une communauté active'
);
select is_empty(
  $$ select * from public.get_community_theme('theme-suspendu.localhost') $$,
  'une communauté suspendue ne renvoie rien, thème compris'
);
select throws_ok($$ select theme from kairo.communities $$, '42501', null, 'anon ne peut pas lire la colonne theme directement');
select throws_ok(
  $$ update kairo.communities set theme = '{"surface": "#000000"}' $$,
  '42501', null, 'anon ne peut pas modifier un thème'
);
select throws_ok($$ select kairo.is_valid_theme('{}') $$, '42501', null, 'anon ne peut pas entrer dans le schéma kairo pour valider un thème');

select * from finish();
rollback;
