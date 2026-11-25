-- Lot 28 · 0.7.0 · Les dons (cahier 4.8, décision 21) : catégories et modes de paiement (V07-01), `donations` en
-- cents (V07-02), et leur sécurité (V07-03, règle 6 : données sensibles, politiques plus strictes).
--
-- Qui voit quoi (fiche 0.7.0, SECURITE-RLS) :
--   | Rôle          | Totaux | Quêtes            | Dons nominatifs                                  |
--   | Trésorier     | oui    | saisie et lecture | saisie et lecture                                |
--   | Pasteur       | oui    | lecture           | NON, sauf délégation du pasteur principal (V05-16) |
--   | Super admin   | oui    | lecture           | NON, sauf délégation du pasteur principal         |
--   | Les autres    | non    | non               | non                                              |
-- Les dons nominatifs passent par has_sensitive_access(église, 'named_donations') : trésorier, ou délégation active.
-- Jamais de nombre à virgule : des cents en entier, avec la devise de l'église. Module « Dons » vérifié partout
-- (règle 11). Écritures par fonctions seulement, journalisées avec l'avant et l'après ; le journal des dons n'est lu
-- que par qui peut lire les dons nominatifs (sinon le super admin y lirait le nom du donateur).

-- ---------------------------------------------------------------------------
-- 1. Les droits
-- ---------------------------------------------------------------------------
-- Lire les catégories, les modes et les quêtes, et voir les totaux : trésorier, pasteur, super admin (aal2 par has_role)
create function public.can_read_donations(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_module(p_church, 'donations') and public.my_session_is_active()
    and public.has_role(p_church, array['treasurer', 'pastor', 'super_admin']::public.app_role[]);
$$;
-- Saisir et corriger un don : le trésorier seulement (une délégation donne la lecture, jamais l'écriture)
create function private.can_record_donations(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_module(p_church, 'donations') and public.my_session_is_active()
    and public.has_role(p_church, array['treasurer']::public.app_role[]);
$$;
-- Régler les catégories et les modes (« Réglages » de l'église, jamais la console, décision 20)
create function private.can_manage_donation_settings(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_module(p_church, 'donations') and public.my_session_is_active()
    and public.has_role(p_church, array['treasurer', 'pastor', 'super_admin']::public.app_role[]);
$$;

-- ---------------------------------------------------------------------------
-- 2. Catégories de dons et modes de paiement (V07-01) : nom, ordre, retirés (archived_at), jamais effacés
-- ---------------------------------------------------------------------------
create table public.donation_categories (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  position integer not null default 0 check (position between 0 and 999),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (community_id, church_id, id),
  foreign key (community_id, church_id) references kairo.churches (community_id, id)
);
create unique index donation_categories_name on public.donation_categories (church_id, lower(btrim(name)))
  where archived_at is null;
create index donation_categories_church on public.donation_categories (community_id, church_id);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 60),
  position integer not null default 0 check (position between 0 and 999),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (community_id, church_id, id),
  foreign key (community_id, church_id) references kairo.churches (community_id, id)
);
create unique index payment_methods_name on public.payment_methods (church_id, lower(btrim(name)))
  where archived_at is null;
create index payment_methods_church on public.payment_methods (community_id, church_id);

alter table public.donation_categories enable row level security;
alter table public.payment_methods enable row level security;
revoke all on public.donation_categories from public, anon, authenticated, service_role;
revoke all on public.payment_methods from public, anon, authenticated, service_role;
grant select on public.donation_categories to authenticated;
grant select on public.payment_methods to authenticated;
create policy donation_categories_select on public.donation_categories for select to authenticated
  using (public.can_read_donations(church_id));
create policy payment_methods_select on public.payment_methods for select to authenticated
  using (public.can_read_donations(church_id));
create trigger audit after insert or update or delete on public.donation_categories
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.payment_methods
  for each row execute function public.audit_trigger();

-- Ajouter ou renommer (p_id) une catégorie ou un mode ; le retirer (archivé : les dons passés le gardent)
create function public.save_donation_option(p_church uuid, p_kind text, p_name text, p_position integer default 0,
  p_id uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_id uuid;
begin
  if not private.can_manage_donation_settings(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  select community_id into v_community from kairo.churches where id = p_church;
  if p_kind = 'category' then
    if p_id is null then
      insert into public.donation_categories (community_id, church_id, name, position)
      values (v_community, p_church, btrim(p_name), coalesce(p_position, 0)) returning id into v_id;
    else
      update public.donation_categories set name = btrim(p_name), position = coalesce(p_position, 0)
      where id = p_id and church_id = p_church and archived_at is null returning id into v_id;
    end if;
  elsif p_kind = 'method' then
    if p_id is null then
      insert into public.payment_methods (community_id, church_id, name, position)
      values (v_community, p_church, btrim(p_name), coalesce(p_position, 0)) returning id into v_id;
    else
      update public.payment_methods set name = btrim(p_name), position = coalesce(p_position, 0)
      where id = p_id and church_id = p_church and archived_at is null returning id into v_id;
    end if;
  else
    raise exception 'Type inconnu' using errcode = 'check_violation';
  end if;
  if v_id is null then
    raise exception 'Introuvable' using errcode = 'insufficient_privilege';
  end if;
  return v_id;
end;
$$;

create function public.archive_donation_option(p_church uuid, p_kind text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.can_manage_donation_settings(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_kind = 'category' then
    update public.donation_categories set archived_at = now() where id = p_id and church_id = p_church and archived_at is null;
  elsif p_kind = 'method' then
    update public.payment_methods set archived_at = now() where id = p_id and church_id = p_church and archived_at is null;
  else
    raise exception 'Type inconnu' using errcode = 'check_violation';
  end if;
  if not found then
    raise exception 'Introuvable' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Les dons (V07-02)
-- ---------------------------------------------------------------------------
create table public.donations (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  service_id uuid,
  category_id uuid not null,
  payment_method_id uuid not null,
  -- Des cents en entier : 1 cent à 1 000 000,00 par don
  amount_cents integer not null check (amount_cents between 1 and 100000000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  donated_on date not null check (donated_on >= date '2000-01-01'),
  -- Nul : une quête (sans donateur). Sinon : un don nominatif (règle 6)
  person_id uuid,
  recorded_by uuid not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id),
  foreign key (community_id, church_id, service_id) references public.services (community_id, church_id, id),
  foreign key (community_id, church_id, category_id) references public.donation_categories (community_id, church_id, id),
  foreign key (community_id, church_id, payment_method_id) references public.payment_methods (community_id, church_id, id),
  foreign key (community_id, person_id) references public.persons (community_id, id),
  foreign key (community_id, recorded_by) references public.persons (community_id, id)
);
create index donations_church_day on public.donations (church_id, donated_on);
create index donations_community on public.donations (community_id);
create index donations_service on public.donations (service_id);
create index donations_category on public.donations (category_id);
create index donations_method on public.donations (payment_method_id);
create index donations_person on public.donations (person_id);
create index donations_recorded_by on public.donations (recorded_by);

alter table public.donations enable row level security;
revoke all on public.donations from public, anon, authenticated, service_role;
grant select on public.donations to authenticated;
-- V07-03 · Les dons nominatifs : trésorier ou délégation active (has_sensitive_access : aal2, session, module)
create policy donations_select_named on public.donations for select to authenticated
  using (person_id is not null and archived_at is null and public.has_sensitive_access(church_id, 'named_donations'));
-- Les quêtes (sans donateur) : trésorier, pasteur, super admin
create policy donations_select_offerings on public.donations for select to authenticated
  using (person_id is null and archived_at is null and public.can_read_donations(church_id));
-- L'avant et l'après de chaque modification (critère de la fiche), y compris le donateur : journal complet
create trigger audit after insert or update or delete on public.donations
  for each row execute function public.audit_trigger();

-- Les vérifications d'un don : catégorie et mode actifs de l'église, culte de l'église, date pas dans le futur
-- (fuseau de l'église), devise de l'église, donateur rattaché à l'église.
create function private.check_donation(p_church uuid, p_service uuid, p_category uuid, p_method uuid,
  p_amount_cents integer, p_donated_on date, p_person uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date;
begin
  select (now() at time zone timezone)::date into v_today from kairo.churches where id = p_church;
  if p_amount_cents is null or p_amount_cents < 1 or p_amount_cents > 100000000 then
    raise exception 'Montant hors des limites' using errcode = 'check_violation';
  end if;
  if p_donated_on is null or p_donated_on > v_today then
    raise exception 'Date dans le futur' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.donation_categories where id = p_category and church_id = p_church and archived_at is null)
     or not exists (select 1 from public.payment_methods where id = p_method and church_id = p_church and archived_at is null) then
    raise exception 'Catégorie ou mode inconnu' using errcode = 'check_violation';
  end if;
  if p_service is not null and not exists (
    select 1 from public.services where id = p_service and church_id = p_church and archived_at is null) then
    raise exception 'Culte inconnu' using errcode = 'check_violation';
  end if;
  if p_person is not null and not exists (
    select 1 from public.memberships m join public.persons p on p.id = m.person_id
    where m.person_id = p_person and m.church_id = p_church and p.anonymized_at is null) then
    raise exception 'Donateur inconnu dans cette église' using errcode = 'check_violation';
  end if;
end;
$$;

create function public.record_donation(p_church uuid, p_category uuid, p_method uuid, p_amount_cents integer,
  p_donated_on date, p_service uuid default null, p_person uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church kairo.churches;
  v_recorder uuid;
  v_id uuid;
begin
  if not private.can_record_donations(p_church) then
    raise exception 'Seul le trésorier saisit les dons' using errcode = 'insufficient_privilege';
  end if;
  select * into v_church from kairo.churches where id = p_church;
  v_recorder := public.current_person_id(v_church.community_id);
  perform private.check_donation(p_church, p_service, p_category, p_method, p_amount_cents, p_donated_on, p_person);
  insert into public.donations (community_id, church_id, service_id, category_id, payment_method_id, amount_cents,
    currency, donated_on, person_id, recorded_by)
  values (v_church.community_id, p_church, p_service, p_category, p_method, p_amount_cents, v_church.currency,
    p_donated_on, p_person, v_recorder)
  returning id into v_id;
  return v_id;
end;
$$;

-- Corriger un don (le journal garde l'avant et l'après) ; l'église et la devise ne changent jamais
create function public.update_donation(p_id uuid, p_category uuid, p_method uuid, p_amount_cents integer,
  p_donated_on date, p_service uuid default null, p_person uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.donations where id = p_id and archived_at is null;
  if v_church is null or not private.can_record_donations(v_church) then
    raise exception 'Seul le trésorier corrige les dons' using errcode = 'insufficient_privilege';
  end if;
  perform private.check_donation(v_church, p_service, p_category, p_method, p_amount_cents, p_donated_on, p_person);
  update public.donations
  set category_id = p_category, payment_method_id = p_method, amount_cents = p_amount_cents,
      donated_on = p_donated_on, service_id = p_service, person_id = p_person, updated_at = now()
  where id = p_id;
end;
$$;

-- Retirer un don saisi par erreur : archivé, jamais effacé (règle 5)
create function public.archive_donation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select church_id into v_church from public.donations where id = p_id and archived_at is null;
  if v_church is null or not private.can_record_donations(v_church) then
    raise exception 'Seul le trésorier retire un don' using errcode = 'insufficient_privilege';
  end if;
  update public.donations set archived_at = now(), updated_at = now() where id = p_id;
end;
$$;

-- V07-03 · Les totaux par catégorie (quêtes ET dons nominatifs, sans aucun nom) : trésorier, pasteur, super admin.
-- Les vues agrégées du tableau de bord (V07-08) s'appuieront sur la même règle.
create function public.donation_totals(p_church uuid, p_from date, p_to date)
returns table (category_id uuid, category_name text, currency text, total_cents bigint, offerings_cents bigint,
  named_cents bigint, donations integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, d.currency, sum(d.amount_cents)::bigint,
         coalesce(sum(d.amount_cents) filter (where d.person_id is null), 0)::bigint,
         coalesce(sum(d.amount_cents) filter (where d.person_id is not null), 0)::bigint,
         count(*)::integer
  from public.donations d
  join public.donation_categories c on c.id = d.category_id
  where d.church_id = p_church and d.archived_at is null and d.donated_on between p_from and p_to
    and public.can_read_donations(p_church)
  group by c.id, c.name, c.position, d.currency
  order by c.position, c.name;
$$;

-- ---------------------------------------------------------------------------
-- 4. Le journal des dons : lu seulement par qui lit les dons nominatifs (il contient le donateur)
-- ---------------------------------------------------------------------------
create or replace function public.can_read_audit_row(p_community uuid, p_church uuid, p_table text, p_row uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_table = 'donations' then
      p_church is not null and public.has_sensitive_access(p_church, 'named_donations')
    when p_church is not null then
      public.has_role(p_church, array['super_admin']::public.app_role[])
    when p_table = 'persons' then exists (
      select 1 from public.memberships m
      where m.person_id = p_row
        and public.has_role(m.church_id, array['super_admin']::public.app_role[])
    )
    else exists (
      select 1 from kairo.churches c
      where c.community_id = p_community
        and public.has_role(c.id, array['super_admin']::public.app_role[])
    )
  end;
$$;

-- Une fiche supprimée (Loi 25) : ses dons restent pour la comptabilité de l'église, rattachés à la fiche anonyme
-- (comme les présences) ; le nom disparaît avec la fiche.

revoke all on function public.can_read_donations(uuid) from public, anon, authenticated, service_role;
-- Appelée par les politiques de lecture : exécutable par les sessions (elle ne dit que oui ou non pour soi)
grant execute on function public.can_read_donations(uuid) to authenticated;
revoke all on function private.can_record_donations(uuid),
  private.can_manage_donation_settings(uuid),
  private.check_donation(uuid, uuid, uuid, uuid, integer, date, uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.save_donation_option(uuid, text, text, integer, uuid),
  public.archive_donation_option(uuid, text, uuid),
  public.record_donation(uuid, uuid, uuid, integer, date, uuid, uuid),
  public.update_donation(uuid, uuid, uuid, integer, date, uuid, uuid),
  public.archive_donation(uuid), public.donation_totals(uuid, date, date)
  from public, anon, authenticated, service_role;
grant execute on function public.save_donation_option(uuid, text, text, integer, uuid),
  public.archive_donation_option(uuid, text, uuid),
  public.record_donation(uuid, uuid, uuid, integer, date, uuid, uuid),
  public.update_donation(uuid, uuid, uuid, integer, date, uuid, uuid),
  public.archive_donation(uuid), public.donation_totals(uuid, date, date) to authenticated;
