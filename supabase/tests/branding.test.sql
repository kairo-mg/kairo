-- V01-07 · Compartiment « branding » (logos) : public en lecture par adresse, mais sans liste ni écriture.
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
--
-- La règle (décisions 19 et 21) : AUCUNE politique de lecture sur storage.objects pour anon ni authenticated.
-- Avec une politique « select », n'importe qui pourrait LISTER les fichiers du compartiment, donc découvrir
-- les identifiants de toutes les communautés. Sans politique, le public lit un logo seulement s'il connaît
-- son adresse exacte, ce qui est suffisant pour afficher la page de connexion.
--
-- Ce que ce test ne couvre pas, et qui a été vérifié à la main par l'API :
--   - lire un logo par son adresse publique (200) ;
--   - lister le compartiment avec la clé anon (liste vide) ;
--   - envoyer ou supprimer un fichier avec la clé anon (refusé).
-- Supprimer par SQL est de toute façon interdit par Storage (il faut passer par son API).
begin;
select plan(13);

-- ---------------------------------------------------------------------------
-- Le compartiment
-- ---------------------------------------------------------------------------
select is((select public from storage.buckets where id = 'branding'), true, 'le compartiment branding existe et est public');
select is((select file_size_limit from storage.buckets where id = 'branding'), 1048576::bigint, 'la taille d''un fichier est limitée à 1 Mio');
select is(
  (select allowed_mime_types from storage.buckets where id = 'branding'),
  array['image/png', 'image/svg+xml', 'image/webp'],
  'seuls PNG, SVG et WebP sont acceptés'
);

-- Aucune politique ne donne la lecture à anon, authenticated ou public sur storage.objects, ni pour tout
-- compartiment, ni pour branding. (Un autre compartiment pourra avoir ses propres politiques plus tard.)
select is_empty(
  $$
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and cmd in ('SELECT', 'ALL')
      and roles && array['anon', 'authenticated', 'public']::name[]
      and (qual is null or qual ~ 'branding')
  $$,
  'aucune politique de lecture ne vise le compartiment branding'
);

-- Un fichier de test, créé avec le rôle propriétaire
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('branding', 'communities/test/logo.png') $$,
  'un fichier de test est déposé par le propriétaire'
);

-- ---------------------------------------------------------------------------
-- Rôle anonyme
-- ---------------------------------------------------------------------------
set local role anon;

select is_empty($$ select * from storage.objects where bucket_id = 'branding' $$, 'anon ne peut pas lister les fichiers');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('branding', 'communities/test/pirate.png') $$,
  '42501', null, 'anon ne peut pas envoyer de fichier'
);
select lives_ok(
  $$ update storage.objects set name = 'communities/test/pirate.png' where bucket_id = 'branding' $$,
  'anon peut essayer de renommer un fichier'
);

-- ---------------------------------------------------------------------------
-- Un fidèle connecté n'a pas plus de droits
-- ---------------------------------------------------------------------------
reset role;
set local role authenticated;

select is_empty($$ select * from storage.objects where bucket_id = 'branding' $$, 'authenticated ne peut pas lister les fichiers');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('branding', 'communities/test/pirate.png') $$,
  '42501', null, 'authenticated ne peut pas envoyer de fichier'
);
select lives_ok(
  $$ update storage.objects set name = 'communities/test/pirate.png' where bucket_id = 'branding' $$,
  'authenticated peut essayer de renommer un fichier'
);

-- ---------------------------------------------------------------------------
-- Le propriétaire vérifie : rien n'a bougé
-- ---------------------------------------------------------------------------
reset role;
select is(
  (select count(*)::int from storage.objects where bucket_id = 'branding' and name = 'communities/test/logo.png'),
  1, 'le fichier d''origine est toujours là'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'branding' and name = 'communities/test/pirate.png'),
  0, 'et aucun renommage n''a eu lieu'
);

select * from finish();
rollback;
