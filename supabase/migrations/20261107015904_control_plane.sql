-- V01-05 · Plan de contrôle (décision 2)
-- Le schéma kairo décrit la plateforme : communautés, domaines, modules, cellules, églises.
-- Il n'est JAMAIS exposé à l'API (config.toml : schemas = ["public"]). L'application n'y accède
-- que par des fonctions SECURITY DEFINER placées dans public (voir la migration suivante).

-- Comment lire ce fichier (dans l'ordre) :
--   1. le schéma kairo, fermé à tous les rôles de l'API ;
--   2. les tables : cells, communities, community_domains, community_modules, churches,
--      puis billing_accounts et provisioning_jobs (vides au pilote) ;
--   3. la sécurité, tout à la fin : RLS activée et droits retirés.
-- Pour changer quelque chose APRÈS la fusion : on n'édite pas ce fichier, on écrit une nouvelle migration
-- (pnpm db:migration <nom>, règle 12).

create schema if not exists kairo;

-- Fermé par défaut : aucun rôle de l'API ne peut même entrer dans le schéma
revoke all on schema kairo from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- cells : une base de données par région (une seule au pilote)
-- Aucune adresse de base ici : getCell lira des variables d'environnement (règle 9).
-- ---------------------------------------------------------------------------
create table kairo.cells (
  id uuid primary key default gen_random_uuid(),
  region text not null unique check (region ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  label text not null check (length(btrim(label)) > 0),
  created_at timestamptz not null default now()
);

-- Donnée de référence nécessaire partout (y compris en production) : elle vit dans la migration,
-- pas dans seed.sql, qui ne sert qu'au local.
insert into kairo.cells (region, label) values ('ca-central', 'Canada (Montréal)');

-- ---------------------------------------------------------------------------
-- communities : le client (ex. Vases d'honneur)
-- ---------------------------------------------------------------------------
create table kairo.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(btrim(name)) > 0),
  status text not null default 'active' check (status in ('active', 'suspended', 'archived')),
  logo_path text,
  -- Couleur principale du thème, au format #rrggbb. Les autres rôles de couleur viendront avec V01-10.
  primary_color text check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  default_locale text not null default 'fr' check (default_locale in ('fr', 'en', 'es')),
  plan text,
  -- Règle 5 : on archive, on n'efface pas
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- community_domains : domaine -> communauté (décision 4)
-- ---------------------------------------------------------------------------
create table kairo.community_domains (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  -- En minuscules et sans port : le middleware retire ":3000" avant de chercher (V01-08)
  host text not null unique check (host = lower(host) and host ~ '^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$'),
  is_primary boolean not null default false,
  dns_status text not null default 'pending' check (dns_status in ('pending', 'verified', 'failed')),
  created_at timestamptz not null default now()
);

create index community_domains_community_id_idx on kairo.community_domains (community_id);
-- Un seul domaine principal par communauté
create unique index community_domains_one_primary_idx
  on kairo.community_domains (community_id) where is_primary;

-- ---------------------------------------------------------------------------
-- community_modules : modules optionnels activés par communauté (décision 5)
-- ---------------------------------------------------------------------------
create table kairo.community_modules (
  community_id uuid not null references kairo.communities (id) on delete restrict,
  module_key text not null check (module_key ~ '^[a-z][a-z0-9_]*$'),
  enabled boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (community_id, module_key)
);

-- ---------------------------------------------------------------------------
-- churches : une église locale
-- ---------------------------------------------------------------------------
create table kairo.churches (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  -- La table territories arrive avec V01-06, qui ajoutera la clé étrangère
  territory_id uuid,
  cell_id uuid not null references kairo.cells (id) on delete restrict,
  -- Unique par communauté : /c/[churchSlug] est résolu après le domaine
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (length(btrim(name)) > 0),
  city text not null check (length(btrim(city)) > 0),
  country text not null check (country ~ '^[A-Z]{2}$'),
  locale text not null check (locale in ('fr', 'en', 'es')),
  -- Volontairement sans valeur par défaut : une valeur fausse en silence est pire qu'une erreur
  timezone text not null check (length(btrim(timezone)) > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  is_training boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (community_id, slug)
);

create index churches_community_id_idx on kairo.churches (community_id);
create index churches_cell_id_idx on kairo.churches (cell_id);
create index churches_territory_id_idx on kairo.churches (territory_id);

-- ---------------------------------------------------------------------------
-- billing_accounts et provisioning_jobs : vides au pilote (P), préparées pour 1.1.0 et 1.4.0
-- ---------------------------------------------------------------------------
create table kairo.billing_accounts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  payment_method text,
  created_at timestamptz not null default now()
);

create index billing_accounts_community_id_idx on kairo.billing_accounts (community_id);

create table kairo.provisioning_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (length(btrim(kind)) > 0),
  status text not null default 'pending',
  steps jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Sécurité : RLS activée partout (règle 1), sans aucune politique = fermé à tous les rôles de l'API.
-- Pas de "force row level security" : sur Supabase, le propriétaire (postgres) a BYPASSRLS,
-- donc cela ne protégerait rien.
-- ---------------------------------------------------------------------------
alter table kairo.cells enable row level security;
alter table kairo.communities enable row level security;
alter table kairo.community_domains enable row level security;
alter table kairo.community_modules enable row level security;
alter table kairo.churches enable row level security;
alter table kairo.billing_accounts enable row level security;
alter table kairo.provisioning_jobs enable row level security;

-- Ceinture et bretelles : aucun droit pour les rôles de l'API, maintenant et sur les futures tables
revoke all on all tables in schema kairo from public, anon, authenticated;
alter default privileges in schema kairo revoke all on tables from public, anon, authenticated;
