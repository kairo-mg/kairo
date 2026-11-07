-- V01-05 · Lecture publique minimale du thème d'une communauté, par domaine
--
-- Le schéma kairo est fermé à l'API. Cette fonction est la seule porte d'entrée publique :
-- elle s'exécute avec les droits de son propriétaire (SECURITY DEFINER) et ne renvoie que ce
-- qu'il faut pour afficher la page : identifiant, nom, logo, couleur et langue.
--
-- Règles du guide RLS (SECURITE-RLS.md, règle 5) :
--  - set search_path = '' : aucun nom ne peut être détourné, tout est écrit en toutes lettres ;
--  - les droits sont retirés à tout le monde, puis donnés à ceux qui en ont besoin.
create or replace function public.get_community_theme(p_host text)
returns table (
  id uuid,
  slug text,
  name text,
  logo_path text,
  primary_color text,
  default_locale text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.slug, c.name, c.logo_path, c.primary_color, c.default_locale
  from kairo.community_domains d
  join kairo.communities c on c.id = d.community_id
  where d.host = lower(btrim(p_host))
    -- Une communauté suspendue ou archivée se comporte comme un domaine inconnu :
    -- on ne révèle pas qui est client, ni qui a cessé de l'être.
    and c.status = 'active'
    and c.archived_at is null
  limit 1;
$$;

-- Par défaut Postgres (et Supabase) donnent EXECUTE à tout le monde : on repart de zéro
revoke all on function public.get_community_theme(text) from public, anon, authenticated, service_role;
grant execute on function public.get_community_theme(text) to anon, authenticated;
