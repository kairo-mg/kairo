-- V01-07 · Les données de test (supabase/seed.sql) : de quoi afficher « deux communautés, deux apparences ».
-- Comment lancer : pnpm test:db, sur une base remise à zéro (pnpm db:reset), qui charge seed.sql et le logo.
-- Ce test lit les données de test : il n'a de sens que là où seed.sql est chargé (en local et dans la CI).
begin;
select plan(11);

select is((select name from public.get_community_theme('vdh.localhost')), 'Vases d''honneur', 'vdh.localhost affiche Vases d''honneur');
select is((select primary_color from public.get_community_theme('vdh.localhost')), '#006C69', 'la couleur principale est celle de la charte (valeur web)');
select ok(
  (select logo_path from public.get_community_theme('vdh.localhost')) like 'communities/%/logo.png',
  'le logo de Vases d''honneur est un chemin de fichier dans le compartiment branding'
);
select is(
  (select count(*)::int from storage.objects o
     where o.bucket_id = 'branding'
       and o.name = (select logo_path from public.get_community_theme('vdh.localhost'))),
  1, 'le fichier du logo existe bien dans le compartiment (chargé par supabase/config.toml)'
);

select isnt(
  (select primary_color from public.get_community_theme('eglise-test.localhost')),
  (select primary_color from public.get_community_theme('vdh.localhost')),
  'la communauté test a une autre couleur : deux apparences, un seul code'
);
select is((select logo_path from public.get_community_theme('eglise-test.localhost')), null, 'la communauté test n''a pas de logo (cas à gérer par l''interface)');

select is(
  (select timezone || ' ' || currency from kairo.churches where slug = 'saint-hyacinthe'),
  'America/Toronto CAD', 'Saint-Hyacinthe a son fuseau et sa devise (aucune valeur par défaut en base)'
);
select is(
  (select count(*)::int from public.church_settings where notes_retention_years = 5),
  2, 'les deux églises ont leurs réglages, avec 5 ans de conservation des notes'
);
select is(
  (select count(*)::int from public.territories where community_id = '0a000000-0000-4000-8000-000000000001'),
  4, 'Vases d''honneur a ses quatre territoires'
);
select is(
  (select p.name from public.territories t join public.territories p on p.id = t.parent_id where t.name = 'Québec'),
  'Canada', 'Québec est sous Canada'
);
select is(
  (select t.name from kairo.churches c join public.territories t on t.id = c.territory_id where c.slug = 'saint-hyacinthe'),
  'Québec', 'l''église de Saint-Hyacinthe est rattachée à Québec'
);

select * from finish();
rollback;
