-- V02-01 · Décision 24 : la cellule d'une communauté, là où vivent ses comptes (Supabase Auth).
--
-- Supabase Auth range les comptes (auth.users) par PROJET, donc par cellule, pas par communauté. Pour qu'une personne
-- ait UN compte pour toutes les églises de sa communauté (planche : « un seul compte pour toutes les églises Vases
-- d'honneur »), toutes ces églises doivent vivre dans la même cellule. Ce fichier :
--   1. donne à chaque communauté sa cellule (kairo.communities.cell_id), obligatoire ;
--   2. oblige chaque église à partager la cellule de sa communauté (clé étrangère composée, sans déclencheur) ;
--   3. ajoute la région de la cellule à la fonction publique get_community_theme : l'application sait ainsi à quelle
--      base s'adresser pour la connexion, avant même de connaître une église.
--
-- Pas de valeur par défaut pour cell_id : une communauté créée dans la mauvaise région en silence serait pire qu'une
-- erreur (même règle que churches.timezone). La console (1.1.0) la choisira explicitement.
-- Règle 12 : une migration fusionnée n'est jamais modifiée ; pour changer ceci, on en écrit une nouvelle.

-- ---------------------------------------------------------------------------
-- 1. La cellule de chaque communauté
-- ---------------------------------------------------------------------------
alter table kairo.communities
  add column cell_id uuid references kairo.cells (id) on delete restrict;

-- Les communautés déjà là (préproduction) : la cellule de leurs églises, sinon ca-central (la seule au pilote).
-- Si les églises d'une communauté étaient déjà dans DEUX cellules, on s'arrête : un humain doit trancher.
do $$
begin
  if exists (
    select 1 from kairo.churches group by community_id having count(distinct cell_id) > 1
  ) then
    raise exception 'Décision 24 : une communauté a des églises dans plusieurs cellules ; à corriger avant cette migration';
  end if;
end;
$$;

update kairo.communities c
set cell_id = coalesce(
  (select ch.cell_id from kairo.churches ch where ch.community_id = c.id limit 1),
  (select id from kairo.cells where region = 'ca-central')
);

alter table kairo.communities alter column cell_id set not null;

-- ---------------------------------------------------------------------------
-- 2. Une église vit dans la cellule de sa communauté
--    La clé étrangère composée (community_id, cell_id) -> communities (id, cell_id) l'impose sans déclencheur :
--    une église dans une autre cellule que sa communauté est refusée à l'insertion comme à la modification.
--    Changer la cellule d'une communauté qui a des églises est refusé aussi (on ne déménage pas des données en
--    changeant une colonne : ce sera une procédure, en 2027).
-- ---------------------------------------------------------------------------
alter table kairo.communities
  add constraint communities_id_cell_unique unique (id, cell_id);

alter table kairo.churches
  add constraint churches_community_cell_fkey
  foreign key (community_id, cell_id) references kairo.communities (id, cell_id) on delete restrict;

-- ---------------------------------------------------------------------------
-- 3. La fonction publique renvoie aussi la région de la cellule (une colonne de plus, à la fin)
--    Le type de retour d'une fonction ne se modifie pas : on la supprime et on la recrée. Les sept colonnes d'avant
--    gardent leur nom et leur ordre. Les règles ne changent pas : SECURITY DEFINER, search_path vide, une communauté
--    suspendue ou archivée ne renvoie rien, EXECUTE retiré à tous puis accordé à anon et authenticated.
--    La région n'est pas un secret : c'est le nom d'une zone (« ca-central »), pas une adresse ni une clé.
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
  theme jsonb,
  cell text
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.slug, c.name, c.logo_path, c.primary_color, c.default_locale, c.theme, cl.region
  from kairo.community_domains d
  join kairo.communities c on c.id = d.community_id
  join kairo.cells cl on cl.id = c.cell_id
  where d.host = lower(btrim(p_host))
    and c.status = 'active'
    and c.archived_at is null
  limit 1;
$$;

revoke all on function public.get_community_theme(text) from public, anon, authenticated, service_role;
grant execute on function public.get_community_theme(text) to anon, authenticated;
