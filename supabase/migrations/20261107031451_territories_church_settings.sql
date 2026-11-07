-- V01-06 · Territoires et réglages d'église
--
-- Comment lire ce fichier (dans l'ordre) :
--   1. une contrainte sur kairo.churches, qui sert aux liens « même communauté » plus bas ;
--   2. public.territories : l'arbre des territoires de la communauté ;
--   3. public.church_settings : une ligne de réglages par église, créée automatiquement ;
--   4. la sécurité : RLS activée, aucune politique pour l'instant (fermé à tous les rôles de l'API).
-- La clé étrangère churches.territory_id -> territories est dans la migration SUIVANTE (règle 12 :
-- on n'édite jamais une migration déjà fusionnée, on en écrit une nouvelle).

-- ---------------------------------------------------------------------------
-- 1. Une église est identifiée par (community_id, id) : les tables qui la référencent peuvent ainsi
--    prouver, en base, qu'elles parlent de la même communauté qu'elle (isolation, décision 3).
-- ---------------------------------------------------------------------------
alter table kairo.churches
  add constraint churches_community_id_id_key unique (community_id, id);

-- ---------------------------------------------------------------------------
-- 2. territories : un arbre libre (cahier 12.1)
--    Aucun niveau n'est écrit dans le code : `level` est un simple libellé choisi par la communauté.
--    Exemple de données de test : Mondial -> Amérique du Nord -> Canada -> Québec.
-- ---------------------------------------------------------------------------
create table public.territories (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  parent_id uuid,
  name text not null check (length(btrim(name)) > 0),
  level text not null check (length(btrim(level)) > 0),
  -- Règle 5 : on archive, on n'efface pas
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  -- Sert à la clé étrangère composite ci-dessous et à celle de kairo.churches
  unique (community_id, id),
  -- Un territoire n'est pas son propre parent
  check (parent_id is distinct from id),
  -- Le parent est dans la MÊME communauté (impossible d'accrocher un territoire à celui d'un autre client)
  foreign key (community_id, parent_id) references public.territories (community_id, id) on delete restrict,
  -- Pas deux territoires du même nom sous le même parent (nulls not distinct : vaut aussi pour la racine)
  unique nulls not distinct (community_id, parent_id, name)
);

create index territories_community_id_idx on public.territories (community_id);
create index territories_parent_id_idx on public.territories (parent_id);

-- Un arbre ne doit jamais faire de boucle (A parent de B, B parent de A) : plus tard, les requêtes qui
-- remontent l'arbre (supervision par territoire, 2027) tourneraient sans fin.
create function public.territories_prevent_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is null then
    return new;
  end if;

  -- On remonte les ancêtres du nouveau parent : si on retombe sur ce territoire, c'est une boucle
  if exists (
    with recursive ancestors as (
      select t.id, t.parent_id from public.territories t where t.id = new.parent_id
      union all
      select t.id, t.parent_id from public.territories t join ancestors a on t.id = a.parent_id
    )
    select 1 from ancestors where id = new.id
  ) then
    raise exception 'Un territoire ne peut pas devenir son propre ancêtre' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger territories_prevent_cycle
  before insert or update of parent_id on public.territories
  for each row execute function public.territories_prevent_cycle();

-- ---------------------------------------------------------------------------
-- 3. church_settings : une ligne de réglages par église
--    Ces réglages servent plus tard (alertes, statuts, notes, série) ; la table existe dès maintenant.
-- ---------------------------------------------------------------------------
create table public.church_settings (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null unique,
  -- Nombre de dimanches d'absence avant l'alerte (V05-01)
  absence_threshold integer not null default 2 check (absence_threshold >= 1),
  -- Étapes exigées pour devenir membre : une liste configurable, pas une liste figée (V05-08)
  membership_requirements jsonb not null default '[]'::jsonb
    check (jsonb_typeof(membership_requirements) = 'array'),
  -- Qui peut demander à rejoindre un département (V03-11)
  dept_join_policy text not null default 'all'
    check (dept_join_policy in ('all', 'assembly_and_members', 'members')),
  -- Décision 21 : 5 ans par défaut, de 1 à 10. Seul le pasteur principal la modifie : ce contrôle
  -- est écrit avec les rôles (V02-14 et V03-14), car la RLS filtre des lignes, pas des colonnes.
  -- La nouvelle durée ne vaut que pour les archivages futurs (V05-10).
  notes_retention_years integer not null default 5
    check (notes_retention_years between 1 and 10),
  -- Réglages de la série de présences (décision 17)
  streak jsonb not null default '{}'::jsonb check (jsonb_typeof(streak) = 'object'),
  -- Âge d'autonomie d'un jeune (V03-05)
  youth_autonomy_age integer not null default 14 check (youth_autonomy_age > 0),
  created_at timestamptz not null default now(),
  -- La communauté de la ligne est forcément celle de l'église (isolation)
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict
);

create index church_settings_community_id_idx on public.church_settings (community_id);

-- Chaque église reçoit ses réglages par défaut dès sa création : le code n'a jamais à gérer « pas de ligne ».
create function kairo.create_default_church_settings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.church_settings (community_id, church_id)
  values (new.community_id, new.id);
  return new;
end;
$$;

create trigger churches_create_default_settings
  after insert on kairo.churches
  for each row execute function kairo.create_default_church_settings();

-- Les églises déjà créées (s'il y en a) reçoivent aussi leurs réglages
insert into public.church_settings (community_id, church_id)
select community_id, id from kairo.churches
on conflict (church_id) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Sécurité
--    RLS activée partout (règle 1), sans aucune politique : les politiques arrivent avec les rôles (0.2.0).
--    Sur Supabase, toute table de public donne tous les droits à anon et authenticated par défaut :
--    on retire tout au rôle anonyme, qui n'a rien à faire dans l'administration d'une église.
-- ---------------------------------------------------------------------------
alter table public.territories enable row level security;
alter table public.church_settings enable row level security;

revoke all on public.territories from anon;
revoke all on public.church_settings from anon;

-- Les fonctions de déclencheur n'ont pas à être appelables par l'API
revoke all on function public.territories_prevent_cycle() from public, anon, authenticated, service_role;
revoke all on function kairo.create_default_church_settings() from public, anon, authenticated, service_role;
