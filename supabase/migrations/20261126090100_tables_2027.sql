-- Lot 28 · V07-15 · Tables préparées pour 2027, créées VIDES (cahier 2, annexe C) : l'inventaire (1.6.0), les
-- transferts entre églises (2.1.0) et les rapports mensuels (1.2.0). Elles fixent la forme des données dès le pilote ;
-- leurs écrans et leurs droits arrivent avec leur version. D'ici là : RLS activée, AUCUNE politique et AUCUN droit
-- (règle 1 : « rien sinon ») ; personne ne les lit ni ne les écrit par l'API. Journalisées comme les autres.

create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  category text check (category is null or length(category) <= 60),
  quantity integer not null default 0 check (quantity >= 0),
  location text check (location is null or length(location) <= 200),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (community_id, church_id, id),
  foreign key (community_id, church_id) references kairo.churches (community_id, id)
);
create index inventory_items_church on public.inventory_items (community_id, church_id);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  item_id uuid not null,
  quantity_change integer not null check (quantity_change <> 0),
  reason text check (reason is null or length(reason) <= 300),
  recorded_by uuid,
  recorded_at timestamptz not null default now(),
  foreign key (community_id, church_id, item_id) references public.inventory_items (community_id, church_id, id),
  foreign key (community_id, recorded_by) references public.persons (community_id, id)
);
create index inventory_movements_item on public.inventory_movements (item_id);
create index inventory_movements_church on public.inventory_movements (community_id, church_id);
create index inventory_movements_recorded_by on public.inventory_movements (recorded_by);

-- Un transfert d'une église à une autre de la même communauté ; church_id = l'église de départ
create table public.transfers (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  person_id uuid not null,
  to_church_id uuid not null,
  status text not null default 'requested' check (status in ('requested', 'accepted', 'refused', 'cancelled')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  check (to_church_id <> church_id),
  foreign key (community_id, church_id) references kairo.churches (community_id, id),
  foreign key (community_id, to_church_id) references kairo.churches (community_id, id),
  foreign key (community_id, person_id) references public.persons (community_id, id)
);
create index transfers_church on public.transfers (community_id, church_id);
create index transfers_to_church on public.transfers (community_id, to_church_id);
create index transfers_person on public.transfers (person_id);

create table public.monthly_reports (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  month date not null check (month = date_trunc('month', month)::date),
  figures jsonb not null default '{}'::jsonb check (jsonb_typeof(figures) = 'object'),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (church_id, month),
  foreign key (community_id, church_id) references kairo.churches (community_id, id)
);
create index monthly_reports_church on public.monthly_reports (community_id, church_id);

alter table public.inventory_items enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.transfers enable row level security;
alter table public.monthly_reports enable row level security;
revoke all on public.inventory_items, public.inventory_movements, public.transfers, public.monthly_reports
  from public, anon, authenticated, service_role;

create trigger audit after insert or update or delete on public.inventory_items
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.inventory_movements
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.transfers
  for each row execute function public.audit_trigger('masque');
create trigger audit after insert or update or delete on public.monthly_reports
  for each row execute function public.audit_trigger();
