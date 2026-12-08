-- V01-20 · Les polices du thème : « font-heading » et « font-body », un mot d'une liste fermée (montserrat, system).
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
-- Les données de test sont créées ici et annulées à la fin (rollback) : le test ne dépend pas de seed.sql.
--
-- Code d'erreur : 23514 = règle (check) non respectée.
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
select plan(22);

-- ---------------------------------------------------------------------------
-- 1. Autorisé
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('police-montserrat', 'T', '{"font-heading": "montserrat", "font-body": "montserrat"}') $$,
  'les deux polices à « montserrat » sont acceptées'
);
select lives_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('police-systeme', 'T', '{"font-body": "system"}') $$,
  'une seule police, « system », est acceptée'
);
select lives_ok(
  $$ insert into kairo.communities (slug, name, primary_color, theme) values ('police-et-couleurs', 'T', '#006C69', '{
       "brand-primary-light": "#128C7E", "brand-primary-dark": "#075E54",
       "brand-secondary": "#CEAD1E", "surface": "#FFFFFF", "surface-muted": "#D6D1CE",
       "text-body": "#6D6E71", "text-strong": "#1D1D1F",
       "success": "#006C69", "danger": "#CD3C14", "info": "#527EDB", "warning": "#FFCC00",
       "accent-1": "#B01E29", "accent-2": "#E60065", "accent-3": "#009ADE",
       "accent-4": "#06A7B5", "accent-5": "#EC8001", "accent-6": "#B1C431",
       "font-heading": "montserrat", "font-body": "montserrat"}'::jsonb) $$,
  'le thème complet de la charte (dix-sept couleurs, deux polices) est accepté'
);
select is(kairo.is_valid_theme('{"font-heading": "system"}'), true, 'is_valid_theme : une police de la liste');

-- ---------------------------------------------------------------------------
-- 2. Refusé : une police hors de la liste ou une valeur piégée (injection dans le CSS)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p1', 'T', '{"font-body": "Comic Sans MS"}') $$,
  '23514', null, 'une police hors de la liste est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p2', 'T', '{"font-body": "Montserrat"}') $$,
  '23514', null, 'la liste est en minuscules : « Montserrat » est refusé'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p3', 'T', '{"font-body": "montserrat; background:url(https://exemple.com/x)"}') $$,
  '23514', null, 'du CSS glissé après la police est refusé (injection)'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p4', 'T', '{"font-heading": "montserrat}body{display:none"}') $$,
  '23514', null, 'du CSS qui ferme la règle est refusé (injection)'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p5', 'T', '{"font-heading": "var(--font-montserrat)"}') $$,
  '23514', null, 'une variable CSS est refusée : le code fait la traduction, pas la base'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p6', 'T', '{"font-heading": " montserrat"}') $$,
  '23514', null, 'une espace en trop est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p7', 'T', '{"font-heading": ""}') $$,
  '23514', null, 'une police vide est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p8', 'T', '{"font-heading": 1}') $$,
  '23514', null, 'une police qui est un nombre est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p9', 'T', '{"font-heading": null}') $$,
  '23514', null, 'une police nulle est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p10', 'T', '{"font-heading": ["montserrat"]}') $$,
  '23514', null, 'une police qui est une liste est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p11', 'T', '{"font-heading": "#006C69"}') $$,
  '23514', null, 'une couleur dans un rôle de police est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p12', 'T', '{"brand-secondary": "montserrat"}') $$,
  '23514', null, 'une police dans un rôle de couleur est refusée'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, theme) values ('p13', 'T', '{"font-title": "montserrat"}') $$,
  '23514', null, 'un rôle de police inconnu est refusé'
);
select throws_ok(
  $$ update kairo.communities set theme = '{"font-body": "Arial"}' where slug = 'police-systeme' $$,
  '23514', null, 'une modification vers une police hors de la liste est refusée aussi'
);

-- ---------------------------------------------------------------------------
-- 3. Ce qui était déjà vrai le reste (non-régression de la migration community_theme)
-- ---------------------------------------------------------------------------
select is(kairo.is_valid_theme('{"brand-pink": "#FF00FF"}'), false, 'une clé inconnue est toujours refusée');
select is(kairo.is_valid_theme('{"danger": "red"}'), false, 'une couleur invalide est toujours refusée');
select is(kairo.is_valid_theme('[]'), false, 'une liste est toujours refusée, sans erreur');
select is(
  has_function_privilege('anon', 'kairo.is_valid_theme(jsonb)', 'execute'),
  false,
  'anon ne peut toujours pas appeler la fonction de validation'
);

select * from finish();
rollback;
