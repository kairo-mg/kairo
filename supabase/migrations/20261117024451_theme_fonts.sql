-- V01-20 · Les polices d'une communauté dans son thème : deux nouveaux rôles, « font-heading » et « font-body »
--
-- Ce qui change : kairo.is_valid_theme accepte deux clés de plus. La contrainte communities_theme_valid ne change pas :
-- elle appelle la fonction par son nom (voir la migration community_theme, règle 12 : on n'édite jamais une migration).
-- Ajouter des rôles ne casse aucune ligne existante.
--
-- SÉCURITÉ : la valeur d'une police n'est PAS un nom de police libre. Elle finirait dans le CSS de la page (attribut
-- style de <html>) : « Montserrat; background:url(...) » serait une injection. C'est donc un mot d'une LISTE FERMÉE,
-- que le code traduit en une police qu'il a lui-même chargée (packages/core/src/theme.ts) :
--   montserrat -> la police Montserrat du dépôt (apps/web/app/fonts.ts)
--   system     -> la police du système de l'appareil
-- Ajouter une police (Gotham si l'église achète la licence web) = une migration ET un fichier de police : voulu, relu.
--
-- La liste des rôles de couleur est inchangée (dix-huit). Elle est répétée dans le code (THEME_ROLES, FONT_ROLES et
-- FONTS dans packages/core/src/schemas/theme.ts) : si l'une change, on change les deux.
create or replace function kairo.is_valid_theme(p_theme jsonb)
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
      where jsonb_typeof(role.value) <> 'string'
        or case
          -- Un rôle de couleur : « #rrggbb », rien d'autre
          when role.name = any (array[
              'brand-primary', 'brand-primary-light', 'brand-primary-dark', 'brand-secondary',
              'surface', 'surface-muted', 'text-body', 'text-strong',
              'success', 'danger', 'info', 'warning',
              'accent-1', 'accent-2', 'accent-3', 'accent-4', 'accent-5', 'accent-6'
            ]) then (role.value #>> '{}') !~ '^#[0-9a-fA-F]{6}$'
          -- Un rôle de police : un mot de la liste fermée, en minuscules, rien d'autre
          when role.name = any (array['font-heading', 'font-body'])
            then (role.value #>> '{}') <> all (array['montserrat', 'system'])
          -- Toute autre clé est refusée
          else true
        end
    )
  end;
$$;

-- « create or replace » garde les droits de la fonction : personne d'autre que son propriétaire ne l'appelle
-- (droits retirés dans la migration community_theme). On le redit à l'identique, au cas où.
revoke all on function kairo.is_valid_theme(jsonb) from public, anon, authenticated, service_role;
