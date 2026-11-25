-- Lot 29 · 0.7.0 · La saisie des dons (V07-04) et les exports Excel journalisés (V07-09).
--
-- V07-04 : les quêtes d'un culte se saisissent d'un coup, une ligne par catégorie (record_offerings : tout ou rien) ;
--   un don nominatif se saisit avec record_donation (lot 28) après avoir trouvé le donateur (donor_directory : le
--   trésorier seul, noms des membres de l'église, rien d'autre). Le registre (donation_register) montre à chacun ce
--   que la RLS du lot 28 lui permet : le nom du donateur seulement à qui lit les dons nominatifs.
-- V07-09 : un export ne peut pas partir sans être journalisé : les fonctions d'export écrivent elles-mêmes dans
--   data_exports (qui, quoi, quand, filtres, nombre de lignes) avant de rendre les lignes. Les notes pastorales ne
--   sont jamais exportées (aucune fonction ne les lit).

-- ---------------------------------------------------------------------------
-- 1. La saisie (V07-04)
-- ---------------------------------------------------------------------------
-- Les quêtes d'un culte : [{ "category": uuid, "amount_cents": entier }, …], une catégorie au plus une fois. La date
-- est celle du culte (fuseau de l'église). Tout ou rien : une ligne fausse et rien n'est enregistré.
create function public.record_offerings(p_church uuid, p_service uuid, p_method uuid, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jour date;
  v_item jsonb;
  v_count integer := 0;
begin
  if not private.can_record_donations(p_church) then
    raise exception 'Seul le trésorier saisit les dons' using errcode = 'insufficient_privilege';
  end if;
  select (s.starts_at at time zone c.timezone)::date into v_jour
  from public.services s join kairo.churches c on c.id = s.church_id
  where s.id = p_service and s.church_id = p_church and s.archived_at is null;
  if v_jour is null then
    raise exception 'Culte inconnu' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30
     or (select count(distinct e ->> 'category') from jsonb_array_elements(p_items) e) <> jsonb_array_length(p_items) then
    raise exception 'Lignes invalides' using errcode = 'check_violation';
  end if;
  for v_item in select * from jsonb_array_elements(p_items) loop
    perform public.record_donation(p_church, (v_item ->> 'category')::uuid, p_method,
      (v_item ->> 'amount_cents')::integer, v_jour, p_service, null);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- Trouver un donateur : le trésorier seul, les membres de l'église (appartenance active), noms seulement
create function public.donor_directory(p_church uuid, p_query text)
returns table (person_id uuid, first_name text, last_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.first_name, p.last_name
  from public.memberships m join public.persons p on p.id = m.person_id
  where m.church_id = p_church and m.archived_at is null and p.anonymized_at is null
    and private.can_record_donations(p_church)
    and char_length(btrim(coalesce(p_query, ''))) between 2 and 80
    and (p.first_name || ' ' || p.last_name) ilike '%' || replace(replace(replace(btrim(p_query), '\', '\\'), '%', '\%'), '_', '\_') || '%'
  order by p.last_name, p.first_name
  limit 20;
$$;

-- Le registre d'une période : les quêtes pour qui lit les dons (trésorier, pasteur, super admin), les dons nominatifs
-- et le nom du donateur pour qui lit les dons nominatifs seulement (trésorier, délégation)
create function public.donation_register(p_church uuid, p_from date, p_to date)
returns table (id uuid, donated_on date, service_title text, category_name text, method_name text, amount_cents integer,
  currency text, is_named boolean, donor_name text, recorded_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.donated_on, s.title, c.name, pm.name, d.amount_cents, d.currency, d.person_id is not null,
         case when d.person_id is not null then p.first_name || ' ' || p.last_name end, d.created_at
  from public.donations d
  join public.donation_categories c on c.id = d.category_id
  join public.payment_methods pm on pm.id = d.payment_method_id
  left join public.services s on s.id = d.service_id
  left join public.persons p on p.id = d.person_id
  where d.church_id = p_church and d.archived_at is null and d.donated_on between p_from and p_to
    and p_to - p_from between 0 and 366
    and (case when d.person_id is null then public.can_read_donations(p_church)
              else public.has_sensitive_access(p_church, 'named_donations') end)
  order by d.donated_on desc, d.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- 2. Le journal des exports (V07-09)
-- ---------------------------------------------------------------------------
create table public.data_exports (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  kind text not null check (kind in ('attendances', 'donations')),
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  row_count integer not null check (row_count >= 0),
  exported_by uuid not null,
  exported_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id),
  foreign key (community_id, exported_by) references public.persons (community_id, id)
);
create index data_exports_church on public.data_exports (community_id, church_id, exported_at);
create index data_exports_by on public.data_exports (exported_by);
alter table public.data_exports enable row level security;
revoke all on public.data_exports from public, anon, authenticated, service_role;
grant select on public.data_exports to authenticated;
-- Lus par le super admin et le pasteur principal de l'église ; chacun lit aussi les siens
create policy data_exports_select on public.data_exports for select to authenticated
  using (public.has_role(church_id, array['super_admin']::public.app_role[]) or public.is_principal_pastor(church_id)
         or (exported_by = public.current_person_id(community_id) and public.my_session_is_active()));
create trigger audit after insert or update or delete on public.data_exports
  for each row execute function public.audit_trigger();

create function private.log_export(p_church uuid, p_kind text, p_filters jsonb, p_rows integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.data_exports (community_id, church_id, kind, filters, row_count, exported_by)
  select c.community_id, p_church, p_kind, p_filters, p_rows, public.current_person_id(c.community_id)
  from kairo.churches c where c.id = p_church;
$$;

-- Les présences d'une période : le pasteur et le super admin (aal2 par has_role), module Présences. Date, culte,
-- personne, méthode, membre ou visiteur, statut. Jamais de note pastorale, jamais de coordonnées.
create function public.export_attendances(p_church uuid, p_from date, p_to date)
returns table (starts_at timestamptz, service_title text, first_name text, last_name text, method text,
  is_visitor boolean, status public.membership_status)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rows integer;
  v_tz text;
begin
  if not (public.has_module(p_church, 'presences') and public.my_session_is_active()
          and public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[])) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Période invalide' using errcode = 'check_violation';
  end if;
  select timezone into v_tz from kairo.churches where id = p_church;
  return query
  select s.starts_at, s.title, p.first_name, p.last_name, a.method, a.is_visitor, m.status
  from public.attendances a
  join public.services s on s.id = a.service_id and s.archived_at is null
  join public.persons p on p.id = a.person_id
  left join public.memberships m on m.person_id = a.person_id and m.church_id = a.church_id and m.archived_at is null
  where a.church_id = p_church and a.archived_at is null
    and (s.starts_at at time zone v_tz)::date between p_from and p_to
  order by s.starts_at, p.last_name, p.first_name;
  -- Le nombre de lignes rendues, puis le journal (dans la même transaction : pas d'export sans trace)
  get diagnostics v_rows = row_count;
  perform private.log_export(p_church, 'attendances', jsonb_build_object('from', p_from, 'to', p_to), v_rows);
end;
$$;

-- Les dons d'une période : ce que donation_register montre à la personne (le nom du donateur seulement si son rôle le
-- permet), journalisé
create function public.export_donations(p_church uuid, p_from date, p_to date)
returns table (donated_on date, service_title text, category_name text, method_name text, amount_cents integer,
  currency text, is_named boolean, donor_name text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if not public.can_read_donations(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'Période invalide' using errcode = 'check_violation';
  end if;
  select count(*) into v_rows from public.donation_register(p_church, p_from, p_to);
  perform private.log_export(p_church, 'donations', jsonb_build_object('from', p_from, 'to', p_to,
    'named', public.has_sensitive_access(p_church, 'named_donations')), v_rows);
  return query select r.donated_on, r.service_title, r.category_name, r.method_name, r.amount_cents, r.currency,
    r.is_named, r.donor_name
  from public.donation_register(p_church, p_from, p_to) r order by r.donated_on, r.recorded_at;
end;
$$;

revoke all on function private.log_export(uuid, text, jsonb, integer) from public, anon, authenticated, service_role;
revoke all on function public.record_offerings(uuid, uuid, uuid, jsonb), public.donor_directory(uuid, text),
  public.donation_register(uuid, date, date), public.export_attendances(uuid, date, date),
  public.export_donations(uuid, date, date)
  from public, anon, authenticated, service_role;
grant execute on function public.record_offerings(uuid, uuid, uuid, jsonb), public.donor_directory(uuid, text),
  public.donation_register(uuid, date, date), public.export_attendances(uuid, date, date),
  public.export_donations(uuid, date, date) to authenticated;
