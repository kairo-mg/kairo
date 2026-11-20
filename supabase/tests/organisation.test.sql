-- V01-06 · Territoires et réglages d'église : arbre, rattachement des églises, réglages par défaut, accès fermé.
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
-- Les données de test sont créées ici et annulées à la fin (rollback) : le test ne dépend pas de seed.sql.
--
-- Codes d'erreur utilisés plus bas (voir aussi control_plane.test.sql) :
--   42501 = droit refusé       23514 = règle (check) non respectée
--   23505 = valeur déjà prise  23503 = lien (clé étrangère) invalide
--
-- Les tables n'ont encore AUCUNE politique RLS (elles arrivent avec les rôles, en 0.2.0) :
--   - « autorisé » = le propriétaire de la base lit et écrit (c'est lui qui prépare les données ici) ;
--   - « refusé »   = anon n'a aucun droit, et authenticated ne voit ni n'écrit aucune ligne.
--
-- Ordre du fichier : 1. données et arbre, 2. églises, 3. réglages par défaut et bornes,
-- 4. fonctions de déclencheur, 5. rôle anonyme, 6. fidèle connecté.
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
select plan(38);

-- ---------------------------------------------------------------------------
-- Deux communautés de test, chacune avec une église (la cellule ca-central vient de la migration)
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'org-test-a', 'Communauté A'),
  ('00000000-0000-0000-0000-0000000000b1', 'org-test-b', 'Communauté B');

-- ---------------------------------------------------------------------------
-- 1. L'arbre des territoires : Mondial -> Amérique du Nord -> Canada -> Québec
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into public.territories (id, community_id, parent_id, name, level) values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000a1', null, 'Mondial', 'monde') $$,
  'on crée la racine de l''arbre');
select lives_ok($$ insert into public.territories (id, community_id, parent_id, name, level) values
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'Amérique du Nord', 'continent') $$,
  'on crée un territoire sous la racine');
select lives_ok($$ insert into public.territories (id, community_id, parent_id, name, level) values
  ('00000000-0000-0000-0000-0000000000f3', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f2', 'Canada', 'pays') $$,
  'on crée un territoire de troisième niveau');
select lives_ok($$ insert into public.territories (id, community_id, parent_id, name, level) values
  ('00000000-0000-0000-0000-0000000000f4', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f3', 'Québec', 'province') $$,
  'on crée un territoire de quatrième niveau');

select throws_ok(
  $$ update public.territories set parent_id = id where name = 'Mondial' $$,
  '23514', null, 'un territoire n''est pas son propre parent'
);
select throws_ok(
  $$ update public.territories set parent_id = '00000000-0000-0000-0000-0000000000f4' where name = 'Mondial' $$,
  '23514', null, 'une boucle dans l''arbre est refusée (la racine ne peut pas devenir fille de Québec)'
);
select throws_ok(
  $$ insert into public.territories (community_id, parent_id, name, level)
     values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f1', 'Intrus', 'pays') $$,
  '23503', null, 'un territoire ne peut pas être accroché à celui d''une autre communauté'
);
select throws_ok(
  $$ insert into public.territories (community_id, parent_id, name, level)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'Amérique du Nord', 'continent') $$,
  '23505', null, 'deux territoires de même nom sous le même parent sont refusés'
);
select throws_ok(
  $$ insert into public.territories (community_id, parent_id, name, level)
     values ('00000000-0000-0000-0000-0000000000a1', null, 'Mondial', 'monde') $$,
  '23505', null, 'deux racines de même nom sont refusées'
);
select throws_ok(
  $$ insert into public.territories (community_id, parent_id, name, level)
     values ('00000000-0000-0000-0000-0000000000a1', null, '   ', 'monde') $$,
  '23514', null, 'un nom vide est refusé'
);
select lives_ok(
  $$ insert into public.territories (community_id, parent_id, name, level)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f2', 'Mondial', 'monde') $$,
  'le même nom sous un autre parent est accepté'
);

-- ---------------------------------------------------------------------------
-- 2. Le rattachement d'une église à un territoire (clé étrangère de la migration suivante)
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1',
            '00000000-0000-0000-0000-0000000000f4', id, 'eglise-a', 'Église A', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
     from kairo.cells $$,
  'une église se rattache à un territoire de sa communauté'
);
select throws_ok(
  $$ insert into kairo.churches (community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000f4',
            id, 'eglise-b-pirate', 'Église B', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
     from kairo.cells $$,
  '23503', null, 'une église ne peut pas se rattacher au territoire d''une autre communauté'
);
select lives_ok(
  $$ insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000b1',
            null, id, 'eglise-b', 'Église B', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
     from kairo.cells $$,
  'une église peut ne pas avoir de territoire'
);

-- ---------------------------------------------------------------------------
-- 3. Les réglages : créés automatiquement avec l'église, avec les valeurs par défaut de la décision 21
-- ---------------------------------------------------------------------------
select is(
  (select absence_threshold from public.church_settings where church_id = '00000000-0000-0000-0000-0000000000c1'),
  2, 'une nouvelle église reçoit ses réglages : seuil d''absence à 2'
);
select is(
  (select notes_retention_years from public.church_settings where church_id = '00000000-0000-0000-0000-0000000000c1'),
  5, 'la durée de conservation des notes est de 5 ans par défaut (décision 21)'
);
select is(
  (select dept_join_policy from public.church_settings where church_id = '00000000-0000-0000-0000-0000000000c1'),
  'all', 'la politique d''adhésion aux départements est « all » par défaut'
);
select is(
  (select youth_autonomy_age from public.church_settings where church_id = '00000000-0000-0000-0000-0000000000c1'),
  14, 'l''âge d''autonomie des jeunes est de 14 ans par défaut'
);

select throws_ok(
  $$ insert into public.church_settings (community_id, church_id)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1') $$,
  '23505', null, 'une église n''a qu''une seule ligne de réglages'
);
select throws_ok(
  $$ update public.church_settings set community_id = '00000000-0000-0000-0000-0000000000b1'
     where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23503', null, 'les réglages d''une église ne peuvent pas être rattachés à une autre communauté'
);
select throws_ok(
  $$ update public.church_settings set notes_retention_years = 0 where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', null, 'une durée de conservation de 0 an est refusée'
);
select throws_ok(
  $$ update public.church_settings set notes_retention_years = 11 where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', null, 'une durée de conservation de 11 ans est refusée'
);
select lives_ok(
  $$ update public.church_settings set notes_retention_years = 1 where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  'une durée de conservation de 1 an est acceptée (borne basse)'
);
select lives_ok(
  $$ update public.church_settings set notes_retention_years = 10 where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  'une durée de conservation de 10 ans est acceptée (borne haute)'
);
select throws_ok(
  $$ update public.church_settings set dept_join_policy = 'tout_le_monde' where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', null, 'une politique d''adhésion inconnue est refusée'
);
select throws_ok(
  $$ update public.church_settings set membership_requirements = '{}'::jsonb where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', null, 'les étapes exigées doivent être une liste, pas un objet'
);
select throws_ok(
  $$ update public.church_settings set absence_threshold = 0 where church_id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23514', null, 'un seuil d''absence de 0 est refusé'
);

-- ---------------------------------------------------------------------------
-- 4. Les fonctions de déclencheur ne sont pas appelables par l'API
-- ---------------------------------------------------------------------------
select is(has_function_privilege('anon', 'public.territories_prevent_cycle()', 'execute'), false, 'anon ne peut pas appeler la fonction anti-boucle');
select is(has_function_privilege('authenticated', 'public.territories_prevent_cycle()', 'execute'), false, 'authenticated ne peut pas appeler la fonction anti-boucle');
select is(has_function_privilege('authenticated', 'kairo.create_default_church_settings()', 'execute'), false, 'authenticated ne peut pas appeler la fonction des réglages par défaut');

-- ---------------------------------------------------------------------------
-- 5. Rôle anonyme : aucun droit sur ces deux tables
-- ---------------------------------------------------------------------------
set local role anon;

select throws_ok($$ select 1 from public.territories $$, '42501', null, 'anon ne peut pas lire territories');
select throws_ok($$ select 1 from public.church_settings $$, '42501', null, 'anon ne peut pas lire church_settings');
select throws_ok(
  $$ insert into public.territories (community_id, name, level) values ('00000000-0000-0000-0000-0000000000a1', 'Pirate', 'pays') $$,
  '42501', null, 'anon ne peut pas écrire dans territories'
);

-- ---------------------------------------------------------------------------
-- 6. Un fidèle connecté : aucune politique ET aucun droit sur ces tables (migration explicit_table_grants) :
--    refusé dès la table, avant même la RLS. Seules les fonctions SECURITY DEFINER y vont.
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;

select throws_ok($$ select * from public.territories $$, '42501', null, 'authenticated ne lit pas territories (aucun droit)');
select is_empty($$ select * from public.church_settings $$, 'church_settings : un fidèle sans rôle n''en lit aucune ligne (V03-14 : lecture réservée au pasteur et au super admin)');
select throws_ok(
  $$ insert into public.territories (community_id, name, level) values ('00000000-0000-0000-0000-0000000000a1', 'Pirate', 'pays') $$,
  '42501', null, 'authenticated ne peut pas créer de territoire'
);
select throws_ok(
  $$ update public.church_settings set notes_retention_years = 1 $$,
  '42501', null, 'authenticated ne peut pas modifier un réglage'
);

-- Le propriétaire vérifie : la valeur (10, fixée plus haut) n'a pas bougé
reset role;
select is(
  (select notes_retention_years from public.church_settings where church_id = '00000000-0000-0000-0000-0000000000c1'),
  10, 'mais aucun réglage n''a été modifié'
);

select * from finish();
rollback;
