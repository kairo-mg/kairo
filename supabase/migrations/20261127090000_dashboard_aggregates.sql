-- Lot 30 · 0.7.0 · Le tableau de bord (cahier 4.9) : les vues agrégées (V07-08), les indicateurs clés (V07-05) et
-- leurs filtres (V07-07 : période, tribu, type de culte).
--
-- RAPIDE ET SANS DONNÉE PERSONNELLE : tout ce qui sort est un nombre (présents, visiteurs, enfants, moyennes, nouveaux
-- venus, montants, nombre de fidèles à suivre) ou le nom d'un culte, d'une tribu, d'une catégorie. Jamais un nom de
-- personne, une date de naissance, une coordonnée ou un don nominatif identifiable.
-- Pour le pasteur et le super admin (aal2 par has_role) ; les dons seulement s'ils peuvent lire les totaux
-- (can_read_donations, module Dons) ; les fidèles à suivre seulement avec le module Suivi pastoral.

-- ---------------------------------------------------------------------------
-- 1. La vue agrégée (V07-08) : une ligne par culte, des comptes seulement. Dans le schéma privé : aucune session ne la
--    lit directement ; les fonctions du tableau de bord la lisent après avoir vérifié les droits.
-- ---------------------------------------------------------------------------
create view private.service_attendance_stats as
select s.id as service_id, s.community_id, s.church_id, s.service_type_id, s.title, s.starts_at,
       count(a.id) as present,
       count(a.id) filter (where a.is_visitor) as visitors,
       count(a.id) filter (where m.status = 'child') as children
from public.services s
left join public.attendances a on a.service_id = s.id and a.archived_at is null
left join public.memberships m on m.person_id = a.person_id and m.church_id = s.church_id and m.archived_at is null
where s.archived_at is null
group by s.id;
revoke all on private.service_attendance_stats from public, anon, authenticated, service_role;

-- Le pasteur et le super admin de l'église, module Présences actif
create function private.can_read_dashboard(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_module(p_church, 'presences') and public.my_session_is_active()
    and public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[]);
$$;

-- Les bornes d'une période civile (fuseau de l'église) : le mois, le trimestre ou l'année en cours jusqu'à aujourd'hui,
-- et la même période juste avant (en entier)
create function private.dashboard_period(p_period text, p_today date)
returns table (from_day date, to_day date, prev_from date, prev_to date)
language sql
immutable
set search_path = ''
as $$
  with b as (
    select case p_period
             when 'quarter' then date_trunc('quarter', p_today)::date
             when 'year' then date_trunc('year', p_today)::date
             else date_trunc('month', p_today)::date end as debut,
           case p_period when 'quarter' then interval '3 months' when 'year' then interval '1 year'
             else interval '1 month' end as duree
  )
  select debut, p_today, (debut - duree)::date, debut - 1 from b;
$$;

-- ---------------------------------------------------------------------------
-- 2. Les indicateurs clés (V07-05), avec les filtres (V07-07)
--    - p_period : 'month' (défaut), 'quarter', 'year' ;
--    - p_tribe : ne compter que les présences des membres actifs de cette tribu (et les nouveaux venus de la tribu) ;
--    - p_service_type : ne regarder que ce type de culte.
--    Dernier culte : le plus récent déjà commencé (du type choisi). Moyenne sur 4 : les 4 derniers cultes de ce type.
--    Moyenne de la période et de la période précédente : la présence moyenne par culte.
-- ---------------------------------------------------------------------------
create function public.dashboard_kpis(p_church uuid, p_period text default 'month', p_tribe uuid default null,
  p_service_type uuid default null, p_as_of timestamptz default now())
returns table (
  period_from date,
  period_to date,
  last_service_title text,
  last_service_at timestamptz,
  last_present integer,
  last_visitors integer,
  last_children integer,
  avg_last_4 integer,
  period_avg integer,
  previous_avg integer,
  newcomers integer,
  previous_newcomers integer,
  donations_cents bigint,
  donation_categories integer,
  currency text,
  to_follow integer,
  to_call integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_today date;
  p record;
begin
  if not private.can_read_dashboard(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_period not in ('month', 'quarter', 'year') then
    raise exception 'Période inconnue' using errcode = 'check_violation';
  end if;
  if p_tribe is not null and not exists (select 1 from public.tribes where id = p_tribe and church_id = p_church) then
    raise exception 'Tribu inconnue' using errcode = 'check_violation';
  end if;
  select timezone into v_tz from kairo.churches where id = p_church;
  v_today := (p_as_of at time zone v_tz)::date;
  select * into p from private.dashboard_period(p_period, v_today);

  return query
  with cultes as (
    -- Les cultes déjà commencés de l'église, du type choisi, avec leurs comptes (filtrés sur la tribu si demandé)
    select s.service_id, s.title, s.starts_at, (s.starts_at at time zone v_tz)::date as jour,
           case when p_tribe is null then s.present
                else (select count(*) from public.attendances a
                      join public.memberships m on m.person_id = a.person_id and m.church_id = p_church and m.archived_at is null
                      join public.group_members g on g.membership_id = m.id and g.group_type = 'tribe'
                        and g.group_id = p_tribe and g.status = 'active'
                      where a.service_id = s.service_id and a.archived_at is null) end as present,
           case when p_tribe is null then s.visitors else 0 end as visitors,
           case when p_tribe is null then s.children else 0 end as children
    from private.service_attendance_stats s
    where s.church_id = p_church and s.starts_at <= p_as_of
      and (p_service_type is null or s.service_type_id = p_service_type)
  ),
  dernier as (select * from cultes order by starts_at desc limit 1),
  quatre as (select present from cultes order by starts_at desc limit 4),
  arrivees as (
    select (m.joined_at at time zone v_tz)::date as jour
    from public.memberships m join public.persons pe on pe.id = m.person_id and pe.anonymized_at is null
    where m.church_id = p_church and m.archived_at is null and m.status <> 'transferred'
      and (p_tribe is null or exists (select 1 from public.group_members g where g.membership_id = m.id
             and g.group_type = 'tribe' and g.group_id = p_tribe and g.status = 'active'))
  ),
  -- Rien (null) pour qui ne lit pas les totaux ; 0 pour qui les lit, même sans aucun don sur la période
  dons as (
    select case when public.can_read_donations(p_church) then coalesce(sum(t.total_cents), 0)::bigint end as total,
           case when public.can_read_donations(p_church) then count(t.category_id)::integer end as categories,
           min(t.currency) as devise
    from public.donation_totals(p_church, p.from_day, p.to_day) t
  ),
  suivi as (
    select count(*)::integer as total, count(*) filter (where f.state = 'to_call')::integer as appeler
    from public.follow_up_list(p_church) f
    where public.has_module(p_church, 'pastoral_care')
  )
  select p.from_day, p.to_day,
         (select title from dernier), (select starts_at from dernier),
         (select present::integer from dernier), (select visitors::integer from dernier),
         (select children::integer from dernier),
         (select round(avg(present))::integer from quatre),
         (select round(avg(present))::integer from cultes where jour between p.from_day and p.to_day),
         (select round(avg(present))::integer from cultes where jour between p.prev_from and p.prev_to),
         (select count(*)::integer from arrivees where jour between p.from_day and p.to_day),
         (select count(*)::integer from arrivees where jour between p.prev_from and p.prev_to),
         (select total from dons), (select categories from dons), (select devise from dons),
         (select total from suivi), (select appeler from suivi);
end;
$$;

-- La présence par tribu au dernier culte (du type choisi) : présents parmi les membres actifs de chaque tribu
create function public.dashboard_tribes(p_church uuid, p_service_type uuid default null, p_as_of timestamptz default now())
returns table (tribe_id uuid, tribe_name text, present integer, members integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_service uuid;
begin
  if not private.can_read_dashboard(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  select s.service_id into v_service from private.service_attendance_stats s
  where s.church_id = p_church and s.starts_at <= p_as_of
    and (p_service_type is null or s.service_type_id = p_service_type)
  order by s.starts_at desc limit 1;
  return query
  select t.id, t.name,
         (select count(*)::integer from public.group_members g
          join public.memberships m on m.id = g.membership_id and m.archived_at is null
          join public.attendances a on a.person_id = m.person_id and a.service_id = v_service and a.archived_at is null
          where g.group_id = t.id and g.group_type = 'tribe' and g.status = 'active'),
         (select count(*)::integer from public.group_members g
          join public.memberships m on m.id = g.membership_id and m.archived_at is null
          where g.group_id = t.id and g.group_type = 'tribe' and g.status = 'active')
  from public.tribes t
  where t.church_id = p_church and t.archived_at is null
  order by t.name;
end;
$$;

-- Les index qui gardent le tableau de bord rapide (critère : moins de 2 secondes avec 300 fidèles et un an de présences)
create index if not exists attendances_service on public.attendances (service_id) where archived_at is null;
create index if not exists memberships_church_joined on public.memberships (church_id, joined_at) where archived_at is null;

revoke all on function private.can_read_dashboard(uuid), private.dashboard_period(text, date)
  from public, anon, authenticated, service_role;
revoke all on function public.dashboard_kpis(uuid, text, uuid, uuid, timestamptz),
  public.dashboard_tribes(uuid, uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.dashboard_kpis(uuid, text, uuid, uuid, timestamptz),
  public.dashboard_tribes(uuid, uuid, timestamptz) to authenticated;
