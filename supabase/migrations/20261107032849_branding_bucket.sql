-- V01-07 · Compartiment Storage « branding » : les logos des communautés
--
-- Le logo d'une communauté est un fichier, stocké ici. Son chemin est écrit dans
-- kairo.communities.logo_path (ex. communities/<id>/logo.png). Remplacer le logo = remplacer ce fichier,
-- sans toucher au code ni à la base (décisions 5 et 21).
--
-- Le compartiment est créé par une migration pour exister PARTOUT (local, préproduction, production).
-- En local, c'est supabase/config.toml qui charge en plus les fichiers de test.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'branding',
  'branding',
  -- PUBLIC : la page de connexion affiche le logo à une personne qui n'est pas connectée. Le public lit un
  -- logo par son adresse exacte ; un logo n'a rien de secret.
  true,
  -- 1 Mio au plus : un logo, pas une photo
  1048576,
  -- SVG : le vrai logo de l'église arrive dans ce format. Un SVG peut contenir du code ; il ne doit donc
  -- être affiché que dans une balise <img> (où le code ne s'exécute pas), jamais en ligne dans la page.
  array['image/png', 'image/svg+xml', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- VOLONTAIREMENT AUCUNE politique sur storage.objects pour anon ni authenticated.
--
-- Un compartiment public se lit sans politique, par l'adresse du fichier. Une politique « select »
-- permettrait en plus de LISTER les fichiers du compartiment, donc de découvrir les identifiants de toutes
-- les communautés (décision 19 : on n'expose pas l'existence des églises).
-- Écrire un logo (envoyer, remplacer, supprimer) est réservé à l'équipe Kaïro, avec la clé de service ;
-- plus tard par la console (1.1.0). Un test pgTAP garde cette règle (supabase/tests/branding.test.sql).
-- ---------------------------------------------------------------------------
