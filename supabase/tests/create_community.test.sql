-- Lot 36 · Créer une communauté et sa première église (clé secrète seulement), et poser son logo.
-- Sur les données de test (seed.sql : la communauté « vdh » et son domaine « vdh.localhost »).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(28);

-- ---------------------------------------------------------------------------
-- 1. Réservé à la clé secrète
-- ---------------------------------------------------------------------------
select is(
  has_function_privilege('authenticated',
    'public.create_community_with_first_church(text, text, text, text, jsonb, text, text[], text, text, text, text, text, text)',
    'execute'),
  false, 'un compte de l''application ne peut pas créer de communauté');
select is(
  has_function_privilege('anon',
    'public.create_community_with_first_church(text, text, text, text, jsonb, text, text[], text, text, text, text, text, text)',
    'execute'),
  false, 'un visiteur non connecté ne peut pas créer de communauté');
select is(has_function_privilege('authenticated', 'public.set_community_logo(uuid, text)', 'execute'), false,
  'un compte de l''application ne peut pas poser un logo');
select is(has_function_privilege('anon', 'public.set_community_logo(uuid, text)', 'execute'), false,
  'un visiteur non connecté ne peut pas poser un logo');

select tests.authenticate_as('superadmin@test.local');
select throws_ok(
  $$ select public.create_community_with_first_church('pirate', 'Pirate', 'pirate.example.test', '#006C69', '{}', 'fr',
       array['presences'], 'pirate', 'Pirate', 'Ville', 'CA', 'America/Toronto', 'CAD') $$,
  '42501', null, 'super admin d''une église : refusé (seule l''équipe Kaïro crée une communauté)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. L'équipe Kaïro crée la communauté et sa première église
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok(
  $$ select public.create_community_with_first_church(
       'nouvelle-communaute', '  Nouvelle communauté ', 'Nouvelle.Example.Test', '#006C69',
       '{"brand-secondary": "#CEAD1E", "font-heading": "montserrat", "font-body": "montserrat"}', 'fr',
       array['presences', 'pastoral_care', 'donations', 'live', 'announcements', 'agenda', 'streak'],
       'premiere-eglise', 'Première église', 'Saint-Hyacinthe', 'CA', 'America/Toronto', 'CAD') $$,
  'clé secrète : la communauté et sa première église sont créées');
reset role;

select results_eq(
  $$ select name || ' | ' || status || ' | ' || primary_color || ' | ' || default_locale || ' | ' || (theme ->> 'brand-secondary')
     from kairo.communities where slug = 'nouvelle-communaute' $$,
  array['Nouvelle communauté | active | #006C69 | fr | #CEAD1E'],
  'la communauté : nom sans espaces autour, active, couleur, langue et thème');
select results_eq(
  $$ select d.host || ' | ' || d.is_primary::text || ' | ' || d.dns_status
     from kairo.community_domains d join kairo.communities c on c.id = d.community_id
     where c.slug = 'nouvelle-communaute' $$,
  array['nouvelle.example.test | true | pending'],
  'le domaine : en minuscules, principal');
select results_eq(
  $$ select ch.name || ' | ' || ch.city || ' | ' || ch.timezone || ' | ' || ch.currency || ' | ' || ch.locale
     from kairo.churches ch join kairo.communities c on c.id = ch.community_id
     where c.slug = 'nouvelle-communaute' $$,
  array['Première église | Saint-Hyacinthe | America/Toronto | CAD | fr'],
  'la première église : ville, fuseau, devise et langue');
select is(
  (select ch.cell_id = c.cell_id from kairo.churches ch join kairo.communities c on c.id = ch.community_id
   where c.slug = 'nouvelle-communaute'),
  true, 'l''église vit dans la cellule de sa communauté');
select is(
  (select count(*)::int from public.church_settings s join kairo.churches ch on ch.id = s.church_id
   join kairo.communities c on c.id = ch.community_id where c.slug = 'nouvelle-communaute'),
  1, 'les réglages de l''église sont créés par le déclencheur');
select results_eq(
  $$ select m.module_key || '=' || m.enabled::text from kairo.community_modules m
     join kairo.communities c on c.id = m.community_id where c.slug = 'nouvelle-communaute' order by m.module_key $$,
  array['agenda=true', 'announcements=true', 'birthdays=false', 'donations=true', 'live=true', 'pastoral_care=true',
        'presences=true', 'streak=true'],
  'chaque module a son état : actif s''il est demandé, inactif sinon');
select results_eq(
  $$ select a.table_name || ' ' || a.action || ' ' || a.actor_db_role from public.audit_log a
     join kairo.communities c on c.id = a.community_id
     where c.slug = 'nouvelle-communaute' and a.table_name in ('communities', 'community_domains', 'churches')
     order by a.table_name $$,
  array['churches insert service_role', 'communities insert service_role', 'community_domains insert service_role'],
  'la création est journalisée, avec le rôle de l''appelant');
select is(
  (select count(*)::int from public.persons p join kairo.communities c on c.id = p.community_id
   where c.slug = 'nouvelle-communaute'),
  0, 'aucune fiche de personne n''est créée');

-- ---------------------------------------------------------------------------
-- 3. Les refus, sans rien laisser à moitié créé
-- ---------------------------------------------------------------------------
set local role service_role;
select throws_ok(
  $$ select public.create_community_with_first_church('vdh', 'Doublon', 'doublon.example.test', null, '{}', 'fr',
       array[]::text[], 'eglise', 'Église', 'Ville', 'CA', 'America/Toronto', 'CAD') $$,
  '23505', null, 'un slug de communauté déjà pris est refusé');
select throws_ok(
  $$ select public.create_community_with_first_church('doublon', 'Doublon', 'VDH.localhost', null, '{}', 'fr',
       array[]::text[], 'eglise', 'Église', 'Ville', 'CA', 'America/Toronto', 'CAD') $$,
  '23505', null, 'un domaine déjà relié est refusé, quelle que soit la casse');
select throws_ok(
  $$ select public.create_community_with_first_church('fuseau', 'Fuseau', 'fuseau.example.test', null, '{}', 'fr',
       array[]::text[], 'eglise', 'Église', 'Ville', 'CA', 'Amerique/Nulle-Part', 'CAD') $$,
  '23514', null, 'un fuseau horaire inconnu est refusé');
select throws_ok(
  $$ select public.create_community_with_first_church('module', 'Module', 'module.example.test', null, '{}', 'fr',
       array['presences', 'casino'], 'eglise', 'Église', 'Ville', 'CA', 'America/Toronto', 'CAD') $$,
  '23514', null, 'un module inconnu est refusé');
select throws_ok(
  $$ select public.create_community_with_first_church('serie', 'Série', 'serie.example.test', null, '{}', 'fr',
       array['streak'], 'eglise', 'Église', 'Ville', 'CA', 'America/Toronto', 'CAD') $$,
  '23514', null, 'la série de présences sans le module des présences est refusée');
select throws_ok(
  $$ select public.create_community_with_first_church('theme', 'Thème', 'theme.example.test', null,
       '{"brand-secondary": "red; background:url(x)"}', 'fr',
       array[]::text[], 'eglise', 'Église', 'Ville', 'CA', 'America/Toronto', 'CAD') $$,
  '23514', null, 'un thème invalide est refusé par la contrainte de la table');
select throws_ok(
  $$ select public.create_community_with_first_church('pays', 'Pays', 'pays.example.test', null, '{}', 'fr',
       array[]::text[], 'eglise', 'Église', 'Ville', 'Canada', 'America/Toronto', 'CAD') $$,
  '23514', null, 'un pays qui n''est pas un code à deux lettres est refusé (après la communauté et son domaine)');
reset role;
select is(
  (select count(*)::int from kairo.communities where slug in ('fuseau', 'module', 'serie', 'theme', 'pays')),
  0, 'aucune communauté n''est restée après un refus');
select is(
  (select count(*)::int from kairo.community_domains where host = 'pays.example.test'),
  0, 'tout ou rien : le domaine créé avant l''erreur sur l''église a disparu avec elle');

-- ---------------------------------------------------------------------------
-- 4. Le logo
-- ---------------------------------------------------------------------------
-- L'identifiant est lu AVANT de prendre le rôle service_role (qui n'a aucun droit sur le schéma kairo)
select set_config('tests.communaute', (select id::text from kairo.communities where slug = 'nouvelle-communaute'), true);
set local role service_role;
select lives_ok(
  format($$ select public.set_community_logo(%L, %L) $$, current_setting('tests.communaute'),
    'communities/' || current_setting('tests.communaute') || '/logo.png'),
  'clé secrète : le logo est posé');
select throws_ok(
  format($$ select public.set_community_logo(%L, %L) $$, current_setting('tests.communaute'),
    'communities/0a000000-0000-4000-8000-000000000001/logo.png'),
  '23514', null, 'le chemin d''une autre communauté est refusé');
select throws_ok(
  format($$ select public.set_community_logo(%L, %L) $$, current_setting('tests.communaute'),
    'communities/' || current_setting('tests.communaute') || '/../logo.png'),
  '23514', null, 'un chemin qui sort du dossier est refusé');
select throws_ok(
  $$ select public.set_community_logo('00000000-0000-0000-0000-0000000000aa',
       'communities/00000000-0000-0000-0000-0000000000aa/logo.png') $$,
  'P0002', null, 'une communauté inconnue est refusée');
reset role;
select results_eq(
  $$ select c.logo_path = 'communities/' || c.id || '/logo.png' from kairo.communities c where c.slug = 'nouvelle-communaute' $$,
  array[true], 'le chemin du logo est enregistré');

select * from finish();
rollback;
