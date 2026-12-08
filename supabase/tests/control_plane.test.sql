-- V01-05 · Plan de contrôle : isolation du schéma kairo, fonction du thème, contraintes.
-- Les données de test sont créées ici et annulées à la fin (rollback) : le test ne dépend pas de seed.sql.
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
--
-- Comment lire un test pgTAP :
--   plan(30)      -> on annonce qu'il y aura 30 tests ; si le compte est faux, le fichier échoue ;
--   throws_ok     -> la requête DOIT échouer, avec le code d'erreur Postgres indiqué ;
--   lives_ok      -> la requête DOIT réussir ;
--   is / is_empty -> on compare un résultat à ce qu'on attend (ou on vérifie qu'il est vide) ;
--   begin / rollback -> tout est annulé à la fin : la base reste intacte.
--
-- Les codes d'erreur utilisés plus bas :
--   42501 = droit refusé       23514 = règle (check) non respectée
--   23505 = valeur déjà prise  23502 = valeur obligatoire manquante
--
-- Ordre du fichier : 1. données de test, 2. contraintes, 3. la fonction du thème,
-- 4. le rôle anonyme (anon), 5. un fidèle connecté (authenticated).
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
select plan(30);

-- Données de test (créées avec le rôle propriétaire)
insert into kairo.communities (id, slug, name, status, logo_path, primary_color, default_locale) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-active', 'Communauté active', 'active', 'logos/a.svg', '#112233', 'fr'),
  ('00000000-0000-0000-0000-0000000000a2', 'test-suspendue', 'Communauté suspendue', 'suspended', null, null, 'fr'),
  ('00000000-0000-0000-0000-0000000000a3', 'test-archivee', 'Communauté archivée', 'active', null, null, 'fr');
update kairo.communities set archived_at = now() where slug = 'test-archivee';

insert into kairo.community_domains (community_id, host, is_primary) values
  ('00000000-0000-0000-0000-0000000000a1', 'tests-active.localhost', true),
  ('00000000-0000-0000-0000-0000000000a2', 'tests-suspendue.localhost', true),
  ('00000000-0000-0000-0000-0000000000a3', 'tests-archivee.localhost', true);

-- ---------------------------------------------------------------------------
-- Contraintes (rôle propriétaire)
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ insert into kairo.community_domains (community_id, host) values ('00000000-0000-0000-0000-0000000000a1', 'Majuscules.localhost') $$,
  '23514', null, 'un domaine en majuscules est refusé'
);
select throws_ok(
  $$ insert into kairo.community_domains (community_id, host) values ('00000000-0000-0000-0000-0000000000a1', 'tests-active.localhost:3000') $$,
  '23514', null, 'un domaine avec un port est refusé'
);
select throws_ok(
  $$ insert into kairo.community_domains (community_id, host) values ('00000000-0000-0000-0000-0000000000a2', 'tests-active.localhost') $$,
  '23505', null, 'un domaine déjà pris est refusé'
);
select throws_ok(
  $$ insert into kairo.community_domains (community_id, host, is_primary) values ('00000000-0000-0000-0000-0000000000a1', 'autre.localhost', true) $$,
  '23505', null, 'une communauté ne peut avoir qu''un seul domaine principal'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name) values ('Mauvais Slug', 'X') $$,
  '23514', null, 'un slug invalide est refusé'
);
select throws_ok(
  $$ insert into kairo.communities (slug, name, primary_color) values ('couleur-rouge', 'X', 'red') $$,
  '23514', null, 'une couleur qui n''est pas au format #rrggbb est refusée'
);
select throws_ok(
  $$ insert into kairo.churches (community_id, cell_id, slug, name, city, country, locale, currency)
     select '00000000-0000-0000-0000-0000000000a1', id, 'sans-fuseau', 'X', 'Y', 'CA', 'fr', 'CAD' from kairo.cells $$,
  '23502', null, 'une église sans fuseau horaire est refusée (aucune valeur par défaut)'
);
select throws_ok(
  $$ insert into kairo.churches (community_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000a1', id, 'mauvaise-devise', 'X', 'Y', 'CA', 'fr', 'America/Toronto', 'cad' from kairo.cells $$,
  '23514', null, 'une devise qui n''est pas un code en majuscules est refusée'
);
select lives_ok(
  $$ insert into kairo.churches (community_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000a1', id, 'eglise-ok', 'Église', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD' from kairo.cells $$,
  'une église complète est acceptée'
);
select throws_ok(
  $$ insert into kairo.churches (community_id, cell_id, slug, name, city, country, locale, timezone, currency)
     select '00000000-0000-0000-0000-0000000000a1', id, 'eglise-ok', 'Doublon', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD' from kairo.cells $$,
  '23505', null, 'deux églises d''une même communauté ne peuvent pas avoir le même slug'
);
select is((select count(*)::int from kairo.cells), 1, 'il y a une seule cellule');
select is((select region from kairo.cells), 'ca-central', 'la cellule du pilote est ca-central');

-- ---------------------------------------------------------------------------
-- La fonction du thème : qui peut l'appeler, et comment elle est écrite
-- ---------------------------------------------------------------------------
select is(has_function_privilege('anon', 'public.get_community_theme(text)', 'execute'), true, 'anon peut appeler la fonction du thème');
select is(has_function_privilege('authenticated', 'public.get_community_theme(text)', 'execute'), true, 'authenticated peut appeler la fonction du thème');
select is(has_function_privilege('service_role', 'public.get_community_theme(text)', 'execute'), false, 'service_role n''a pas besoin de la fonction du thème');
select is_definer('public', 'get_community_theme', array['text'], 'la fonction du thème est SECURITY DEFINER');
select is(
  (select proconfig from pg_proc where oid = 'public.get_community_theme(text)'::regprocedure),
  array['search_path=""'],
  'la fonction du thème fixe search_path à vide'
);

-- ---------------------------------------------------------------------------
-- Rôle anonyme : il ne lit aucune table de kairo, mais il peut appeler la fonction
-- ---------------------------------------------------------------------------
set local role anon;

select throws_ok($$ select 1 from kairo.communities $$, '42501', null, 'anon ne peut pas lire kairo.communities');
select throws_ok($$ select 1 from kairo.community_domains $$, '42501', null, 'anon ne peut pas lire kairo.community_domains');
select throws_ok($$ select 1 from kairo.churches $$, '42501', null, 'anon ne peut pas lire kairo.churches');
select throws_ok($$ insert into kairo.communities (slug, name) values ('pirate', 'Pirate') $$, '42501', null, 'anon ne peut pas écrire dans kairo.communities');

select is(
  (select name from public.get_community_theme('tests-active.localhost')),
  'Communauté active',
  'un domaine connu renvoie le thème de sa communauté'
);
select is(
  (select name from public.get_community_theme('  TESTS-Active.LocalHost ')),
  'Communauté active',
  'les majuscules et les espaces sont ignorés'
);
select is_empty($$ select * from public.get_community_theme('inconnu.localhost') $$, 'un domaine inconnu ne renvoie rien');
select is_empty($$ select * from public.get_community_theme('tests-suspendue.localhost') $$, 'une communauté suspendue ne renvoie rien');
select is_empty($$ select * from public.get_community_theme('tests-archivee.localhost') $$, 'une communauté archivée ne renvoie rien');
select is_empty($$ select * from public.get_community_theme(null) $$, 'un domaine nul ne renvoie rien');
select is(
  (select array_agg(k order by k) from (select jsonb_object_keys(to_jsonb(t)) as k from public.get_community_theme('tests-active.localhost') t) s),
  array['cell', 'default_locale', 'id', 'logo_path', 'name', 'primary_color', 'slug', 'theme'],
  'la fonction ne renvoie que les huit colonnes prévues (pas de statut, de plan ni d''église ; « cell » : décision 24)'
);

-- ---------------------------------------------------------------------------
-- Un fidèle connecté n'a pas plus de droits que le rôle anonyme sur kairo
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;

select throws_ok($$ select 1 from kairo.communities $$, '42501', null, 'authenticated ne peut pas lire kairo.communities');
select throws_ok($$ select 1 from kairo.churches $$, '42501', null, 'authenticated ne peut pas lire kairo.churches');

select * from finish();
rollback;
