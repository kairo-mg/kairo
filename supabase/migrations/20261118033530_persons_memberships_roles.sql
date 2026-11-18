-- V02-02 · Personnes, appartenances, rôles (cahier 4.13, décision 12)
--
-- Le principe le plus important du modèle : UNE personne a UNE identité dans sa communauté (persons) ; son LIEN avec
-- une église est une appartenance (memberships), avec un statut, des dates et des rôles (member_roles).
--
-- Comment lire ce fichier (dans l'ordre) :
--   1. les deux énumérations, complètes dès maintenant (on peut ajouter une valeur, jamais en retirer) ;
--   2. persons : la personne, au niveau de la COMMUNAUTÉ ;
--   3. memberships : son lien avec une église ;
--   4. member_roles : ses rôles dans cette église ;
--   5. la sécurité : RLS activée, AUCUNE politique (fermé à tous les rôles de l'API jusqu'à V02-04).
--
-- Partout, des clés étrangères COMPOSÉES (community_id, ...) prouvent dans la base que deux lignes reliées sont de
-- la même communauté : impossible de rattacher une fiche à l'église d'un autre client (isolation, décision 3).
-- Les déclencheurs d'audit arrivent avec V02-06, les politiques RLS avec V02-04.
-- Règle 12 : une migration fusionnée n'est jamais modifiée ; on en écrit une nouvelle.

-- ---------------------------------------------------------------------------
-- 1. Énumérations
--    membership_status : les 7 statuts du cahier (la logique des statuts arrive en 0.5.0).
--    app_role : les 8 rôles du cahier. Répétées dans packages/core (MEMBERSHIP_STATUSES, APP_ROLES) ; un test
--    d'intégration vérifie que les deux listes sont identiques.
-- ---------------------------------------------------------------------------
create type public.membership_status as enum (
  'visitor', 'newcomer', 'assembly', 'member', 'child', 'transferred', 'left'
);

create type public.app_role as enum (
  'super_admin', 'pastor', 'treasurer', 'tribe_leader', 'dept_leader', 'media', 'welcome', 'member'
);

-- ---------------------------------------------------------------------------
-- 2. persons : la personne, une seule fois dans sa communauté
--    EXCEPTION À LA RÈGLE 1 (pas de church_id), comme public.territories : une personne n'appartient pas à UNE
--    église, elle a une appartenance par église (memberships, qui porte church_id). Son isolation passe par
--    community_id, et la lecture par les appartenances (politiques de V02-04).
--    user_id : le compte Supabase Auth (décision 24 : dans la cellule de la communauté). Nul pour un enfant.
--    Un compte supprimé (procédure de la décision 16) laisse la personne : user_id devient nul, rien ne s'efface.
-- ---------------------------------------------------------------------------
create table public.persons (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  user_id uuid references auth.users (id) on delete set null,
  first_name text not null check (length(btrim(first_name)) between 1 and 100),
  last_name text not null check (length(btrim(last_name)) between 1 and 100),
  sex text check (sex in ('male', 'female')),
  birth_date date check (birth_date >= date '1900-01-01'),
  -- En minuscules et sans espaces autour : deux écritures du même courriel ne font pas deux personnes
  email text check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  phone text check (length(btrim(phone)) between 1 and 30),
  locale text not null default 'fr' check (locale in ('fr', 'en', 'es')),
  created_at timestamptz not null default now(),
  -- Sert aux clés étrangères composées des tables qui parlent d'une personne
  unique (community_id, id),
  -- Une fiche par compte et par communauté. Le même compte peut avoir une fiche dans deux communautés
  -- (décision 24 : une identité technique par cellule, des données par communauté).
  unique (community_id, user_id)
);

create index persons_community_id_idx on public.persons (community_id);
create index persons_user_id_idx on public.persons (user_id);

-- ---------------------------------------------------------------------------
-- 3. memberships : le lien d'une personne avec une église (décision 12 : le statut vit ici)
-- ---------------------------------------------------------------------------
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  person_id uuid not null,
  status public.membership_status not null,
  -- L'église d'origine de la personne (une seule active à la fois, index plus bas)
  is_home_church boolean not null default false,
  joined_at timestamptz not null default now(),
  -- Consentement (Loi 25) : la version du texte accepté et le moment, ensemble ou pas du tout
  consent_version text check (length(btrim(consent_version)) between 1 and 50),
  consent_at timestamptz,
  -- Règle 5 : on archive, on n'efface pas
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check ((consent_version is null) = (consent_at is null)),
  -- L'église ET la personne sont de la même communauté que l'appartenance
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict,
  -- Sert à la clé étrangère composée de member_roles (un rôle est dans l'église de l'appartenance)
  unique (community_id, church_id, id)
);

-- Une seule appartenance ACTIVE par personne et par église (l'historique reste, archivé)
create unique index memberships_one_active_per_church_idx
  on public.memberships (person_id, church_id) where archived_at is null;

-- Une seule église d'origine active par personne
create unique index memberships_one_home_church_idx
  on public.memberships (person_id) where is_home_church and archived_at is null;

create index memberships_community_id_idx on public.memberships (community_id);
create index memberships_church_id_idx on public.memberships (church_id);
-- Demandé par V02-03 (fonctions d'autorisation) : retrouver l'appartenance d'une personne dans une église
create index memberships_person_church_idx on public.memberships (person_id, church_id);

-- ---------------------------------------------------------------------------
-- 4. member_roles : les rôles d'une appartenance, sur un périmètre
--    scope_type « church » = toute l'église (pas de scope_id) ; « tribe » ou « department » = une tribu ou un
--    département (scope_id obligatoire). Les tables des tribus et des départements arrivent en 0.3.0, avec la
--    clé étrangère de scope_id.
--    is_lead = le pasteur PRINCIPAL (décision 21) : seulement sur le rôle pastor, un seul actif par église.
--    Qui peut attribuer quel rôle (décision 21, V02-14) : fonctions et politiques à venir, pas ici.
-- ---------------------------------------------------------------------------
create table public.member_roles (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  membership_id uuid not null,
  role public.app_role not null,
  scope_type text not null default 'church' check (scope_type in ('church', 'tribe', 'department')),
  scope_id uuid,
  is_lead boolean not null default false,
  granted_at timestamptz not null default now(),
  -- Règle 5 : un rôle retiré est archivé, pas effacé (trace pour V02-14)
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check ((scope_type = 'church') = (scope_id is null)),
  check (not is_lead or (role = 'pastor' and scope_type = 'church')),
  -- Le rôle est dans l'église ET la communauté de l'appartenance
  foreign key (community_id, church_id, membership_id)
    references public.memberships (community_id, church_id, id) on delete restrict
);

-- Pas deux fois le même rôle actif sur le même périmètre
create unique index member_roles_one_active_idx
  on public.member_roles (membership_id, role, scope_type, scope_id) nulls not distinct
  where archived_at is null;

-- Un seul pasteur principal actif par église
create unique index member_roles_one_lead_per_church_idx
  on public.member_roles (church_id) where is_lead and archived_at is null;

create index member_roles_community_id_idx on public.member_roles (community_id);
create index member_roles_church_id_idx on public.member_roles (church_id);
-- Demandé par V02-03 : les rôles d'une appartenance
create index member_roles_membership_id_idx on public.member_roles (membership_id);

-- ---------------------------------------------------------------------------
-- 5. Sécurité
--    RLS activée (règle 1), SANS politique : fermé à tous les rôles de l'API jusqu'aux politiques de V02-04.
--    On retire tout au rôle anonyme, qui n'a rien à faire avec les fiches des personnes.
-- ---------------------------------------------------------------------------
alter table public.persons enable row level security;
alter table public.memberships enable row level security;
alter table public.member_roles enable row level security;

revoke all on public.persons from anon;
revoke all on public.memberships from anon;
revoke all on public.member_roles from anon;
