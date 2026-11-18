-- Données de test de la PRÉPRODUCTION (kairo-staging) : l'église de test seulement. Fictives, jamais de vraies personnes.
-- Ce fichier n'est PAS chargé par `pnpm db:reset` (qui charge supabase/seed.sql) : on le colle à la main dans l'éditeur SQL
-- de Supabase, une fois, après les migrations. Il sert à PREVIEW_COMMUNITY_HOST=eglise-test.localhost (V01-14) :
-- les adresses d'aperçu Vercel montrent cette communauté.
--
-- Pourquoi pas seed.sql entier : il référence le logo de Vases d'honneur, un fichier qui n'existe pas dans le stockage de la
-- préproduction (image cassée), et la communauté de Vases d'honneur n'a rien à faire dans un environnement d'aperçu.
--
-- Rejouable : on peut le coller deux fois, la seconde ne change rien. Mêmes identifiants que seed.sql.

insert into kairo.communities (id, slug, name, status, logo_path, primary_color, default_locale, theme, cell_id) values
  ('0a000000-0000-4000-8000-000000000002', 'eglise-test', 'Église test', 'active', null, '#5B2A86', 'fr',
   '{"brand-secondary": "#E6B800", "surface-muted": "#EFE9F5", "accent-1": "#2A9D8F"}',
   -- Décision 24 : la cellule de la communauté (où vivent ses comptes)
   (select id from kairo.cells where region = 'ca-central'))
on conflict (id) do nothing;

insert into kairo.community_domains (community_id, host, is_primary, dns_status) values
  ('0a000000-0000-4000-8000-000000000002', 'eglise-test.localhost', true, 'verified')
on conflict (host) do nothing;

insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '0c000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000002', null,
       id, 'eglise-test', 'Église test', 'Ville test', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central'
on conflict (id) do nothing;
