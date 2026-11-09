-- V01-10 · Thème de la communauté : la colonne theme, sa validation, et la fonction publique qui la renvoie
--
-- Comment lire ce fichier (dans l'ordre) :
--   1. la colonne theme (un objet JSON : un rôle de couleur -> une couleur) ;
--   2. la fonction de validation kairo.is_valid_theme, pure ;
--   3. les contraintes qui s'appuient dessus ;
--   4. la fonction publique get_community_theme, recréée avec une colonne de plus.
--
-- RÈGLE D'OR : les clés du JSON sont EXACTEMENT les noms des variables CSS (brand-primary -> --brand-primary).
-- Aucune traduction entre les deux : une traduction finirait un jour par se tromper de nom.
--
-- Pour changer ce fichier APRÈS la fusion : on n'édite pas, on écrit une nouvelle migration (règle 12).
--   - Un nouveau rôle de couleur : une migration qui refait kairo.is_valid_theme avec « create or replace »
--     (la contrainte, elle, ne change pas, puisqu'elle appelle la fonction par son nom). Ajouter un rôle ne
--     casse aucune ligne existante ; en retirer un oblige d'abord à nettoyer les lignes qui l'utilisent.
--   - Une colonne de plus renvoyée par get_community_theme : la ligne reste compatible si on ne fait qu'ajouter
--     (les clients lisent les colonnes par leur nom). Changer ou retirer une colonne est une rupture.

-- ---------------------------------------------------------------------------
-- 1. La colonne theme
--    Un objet JSON de rôles de couleur, tous facultatifs : « {} » est un thème valide (la communauté
--    n'a défini aucune couleur et prend les valeurs par défaut de la plateforme).
-- ---------------------------------------------------------------------------
alter table kairo.communities
  add column theme jsonb not null default '{}'::jsonb;

-- ---------------------------------------------------------------------------
-- 2. La validation, écrite UNE fois, dans la base (la base est la vérité ; le code TypeScript la répète
--    avec Zod, et un test relie les deux).
--    Ce qu'elle accepte : un objet dont chaque clé est un rôle connu et chaque valeur est « #rrggbb ».
--    Ce qu'elle refuse : une clé inconnue, une valeur qui n'est pas une couleur, tout ce qui contient du CSS
--    (« red; background:url(...) »), et tout ce qui n'est pas un objet.
--    « brand-primary » est un rôle connu : mais voir la contrainte de la section 3.
-- ---------------------------------------------------------------------------
create function kairo.is_valid_theme(p_theme jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- CASE garantit l'ordre : on ne regarde les clés que si c'est bien un objet (jsonb_each échoue sinon)
  select case
    when p_theme is null or jsonb_typeof(p_theme) <> 'object' then false
    else not exists (
      select 1
      from jsonb_each(p_theme) as role(name, value)
      where role.name <> all (array[
          'brand-primary', 'brand-primary-light', 'brand-primary-dark', 'brand-secondary',
          'surface', 'surface-muted', 'text-body', 'text-strong',
          'success', 'danger', 'info', 'warning',
          'accent-1', 'accent-2', 'accent-3', 'accent-4', 'accent-5', 'accent-6'
        ])
        or jsonb_typeof(role.value) <> 'string'
        or (role.value #>> '{}') !~ '^#[0-9a-fA-F]{6}$'
    )
  end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Les contraintes
-- ---------------------------------------------------------------------------
alter table kairo.communities
  add constraint communities_theme_valid check (kairo.is_valid_theme(theme));

-- Une seule source pour la couleur principale : primary_color (colonne) OU brand-primary (dans theme),
-- jamais les deux. Si les deux existaient, personne ne saurait laquelle gagne. (Si quelqu'un contournait quand
-- même cette règle, le code de l'application donne la priorité à primary_color.)
alter table kairo.communities
  add constraint communities_primary_one_source
  check (primary_color is null or not (theme ? 'brand-primary'));

-- ---------------------------------------------------------------------------
-- 4. La fonction publique, recréée avec une colonne de plus (theme)
--    Le type de retour d'une fonction ne se modifie pas : on la supprime et on la recrée. Les six colonnes
--    d'avant gardent leur nom et leur ordre, donc un client qui lit par nom continue de fonctionner.
--    Les règles de la migration précédente ne changent pas : SECURITY DEFINER, search_path vide, une communauté
--    suspendue ou archivée ne renvoie rien, EXECUTE retiré à tous puis accordé à anon et authenticated.
-- ---------------------------------------------------------------------------
drop function public.get_community_theme(text);

create function public.get_community_theme(p_host text)
returns table (
  id uuid,
  slug text,
  name text,
  logo_path text,
  primary_color text,
  default_locale text,
  theme jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.slug, c.name, c.logo_path, c.primary_color, c.default_locale, c.theme
  from kairo.community_domains d
  join kairo.communities c on c.id = d.community_id
  where d.host = lower(btrim(p_host))
    and c.status = 'active'
    and c.archived_at is null
  limit 1;
$$;

-- Une fonction qu'on vient de créer reçoit les droits par défaut (tout le monde) : on repart de zéro
revoke all on function public.get_community_theme(text) from public, anon, authenticated, service_role;
grant execute on function public.get_community_theme(text) to anon, authenticated;

-- La fonction de validation n'a rien à faire dans l'API : le schéma kairo est fermé, et elle reste interne
revoke all on function kairo.is_valid_theme(jsonb) from public, anon, authenticated, service_role;
