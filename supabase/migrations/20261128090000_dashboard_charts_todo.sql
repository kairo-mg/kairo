-- Lot 31 · 0.7.0 · Le tableau de bord, suite (cahier 4.9, 4.16) : les séries des graphiques (V07-06) et « À faire cette
-- semaine » (V07-10). Mêmes règles que le lot 30 (dashboard_aggregates) : pour le pasteur et le super admin (aal2 par
-- has_role, private.can_read_dashboard) ; des NOMBRES seulement, jamais un nom de personne ; les dons seulement pour qui
-- lit leurs totaux (can_read_donations, module Dons) ; les filtres tribu et type de culte revérifiés.

-- ---------------------------------------------------------------------------
-- 1. Les présences des 12 dernières semaines (lundi à dimanche, fuseau de l'église) et les mêmes semaines un an plus
--    tôt (52 semaines avant) : la présence MOYENNE par culte de la semaine (une semaine sans culte : null).
-- ---------------------------------------------------------------------------
create function public.dashboard_weekly_presence(p_church uuid, p_tribe uuid default null,
  p_service_type uuid default null, p_as_of timestamptz default now())
returns table (week_end date, average integer, services integer, last_year_average integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_end date;
begin
  if not private.can_read_dashboard(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_tribe is not null and not exists (select 1 from public.tribes where id = p_tribe and church_id = p_church) then
    raise exception 'Tribu inconnue' using errcode = 'check_violation';
  end if;
  select timezone into v_tz from kairo.churches where id = p_church;
  v_end := (p_as_of at time zone v_tz)::date;
  -- Le dimanche de la semaine en cours
  v_end := v_end + ((7 - extract(isodow from v_end)::integer) % 7);
  return query
  with cultes as (
    select (s.starts_at at time zone v_tz)::date as jour,
           case when p_tribe is null then s.present
                else (select count(*) from public.attendances a
                      join public.memberships m on m.person_id = a.person_id and m.church_id = p_church and m.archived_at is null
                      join public.group_members g on g.membership_id = m.id and g.group_type = 'tribe'
                        and g.group_id = p_tribe and g.status = 'active'
                      where a.service_id = s.service_id and a.archived_at is null) end as present
    from private.service_attendance_stats s
    where s.church_id = p_church and s.starts_at <= p_as_of
      and (p_service_type is null or s.service_type_id = p_service_type)
      and (s.starts_at at time zone v_tz)::date between v_end - 7 * 12 - 364 + 1 and v_end
  ),
  semaines as (select (v_end - 7 * g)::date as fin from generate_series(0, 11) g)
  select w.fin,
         (select round(avg(c.present))::integer from cultes c where c.jour between w.fin - 6 and w.fin),
         (select count(*)::integer from cultes c where c.jour between w.fin - 6 and w.fin),
         (select round(avg(c.present))::integer from cultes c where c.jour between w.fin - 364 - 6 and w.fin - 364)
  from semaines w
  order by w.fin;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Les 12 derniers mois : nouveaux venus et dons (total, toutes catégories), et le même mois un an plus tôt.
--    Les dons sont null pour qui ne lit pas leurs totaux.
-- ---------------------------------------------------------------------------
create function public.dashboard_monthly(p_church uuid, p_tribe uuid default null, p_as_of timestamptz default now())
returns table (month date, newcomers integer, last_year_newcomers integer, donations_cents bigint,
  last_year_donations_cents bigint, currency text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_tz text;
  v_mois date;
  v_dons boolean;
  v_devise text;
begin
  if not private.can_read_dashboard(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_tribe is not null and not exists (select 1 from public.tribes where id = p_tribe and church_id = p_church) then
    raise exception 'Tribu inconnue' using errcode = 'check_violation';
  end if;
  select c.timezone, c.currency into v_tz, v_devise from kairo.churches c where c.id = p_church;
  v_mois := date_trunc('month', p_as_of at time zone v_tz)::date;
  v_dons := public.can_read_donations(p_church);
  return query
  with mois as (select (v_mois - make_interval(months => g))::date as debut from generate_series(0, 11) g),
  arrivees as (
    select date_trunc('month', m.joined_at at time zone v_tz)::date as mois
    from public.memberships m join public.persons pe on pe.id = m.person_id and pe.anonymized_at is null
    where m.church_id = p_church and m.archived_at is null and m.status <> 'transferred'
      and (p_tribe is null or exists (select 1 from public.group_members g where g.membership_id = m.id
             and g.group_type = 'tribe' and g.group_id = p_tribe and g.status = 'active'))
  ),
  dons as (
    select date_trunc('month', d.donated_on)::date as mois, d.amount_cents
    from public.donations d
    where v_dons and d.church_id = p_church and d.archived_at is null
      and d.donated_on >= v_mois - interval '23 months'
  )
  select x.debut,
         (select count(*)::integer from arrivees a where a.mois = x.debut),
         (select count(*)::integer from arrivees a where a.mois = (x.debut - interval '1 year')::date),
         case when v_dons then (select coalesce(sum(d.amount_cents), 0)::bigint from dons d where d.mois = x.debut) end,
         case when v_dons then (select coalesce(sum(d.amount_cents), 0)::bigint from dons d
                                where d.mois = (x.debut - interval '1 year')::date) end,
         case when v_dons then v_devise end
  from mois x
  order by x.debut;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. « À faire cette semaine » (V07-10) : des COMPTES, chacun mène à l'écran qui agit.
--    - à appeler : les fidèles à suivre dont l'état est « à appeler » (module Suivi pastoral ; même liste que l'écran) ;
--    - à accueillir : les visiteurs pointés et les nouveaux venus arrivés ces 7 derniers jours (module Présences) ;
--    - invitations expirées : les invitations d'administration non utilisées, expirées depuis moins de 30 jours (le
--      super admin seulement : c'est lui qui les renvoie).
--    total : la somme, pour le compteur du menu.
-- ---------------------------------------------------------------------------
create function public.dashboard_todo(p_church uuid, p_as_of timestamptz default now())
returns table (to_call integer, to_welcome integer, expired_invitations integer, total integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_appeler integer;
  v_accueillir integer;
  v_invitations integer;
begin
  if not private.can_read_dashboard(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if public.has_module(p_church, 'pastoral_care') then
    select count(*)::integer into v_appeler from public.follow_up_list(p_church) f where f.state = 'to_call';
  end if;
  select count(*)::integer into v_accueillir from (
    select a.person_id from public.attendances a
    join public.services s on s.id = a.service_id and s.archived_at is null
    where a.church_id = p_church and a.archived_at is null and a.is_visitor
      and s.starts_at between p_as_of - interval '7 days' and p_as_of
    union
    select m.person_id from public.memberships m join public.persons pe on pe.id = m.person_id and pe.anonymized_at is null
    where m.church_id = p_church and m.archived_at is null and m.status = 'newcomer'
      and m.joined_at between p_as_of - interval '7 days' and p_as_of
  ) x;
  if public.has_role(p_church, array['super_admin']::public.app_role[]) then
    select count(*)::integer into v_invitations from public.invitations i
    where i.church_id = p_church and i.used_at is null and i.revoked_at is null
      and i.expires_at < p_as_of and i.expires_at >= p_as_of - interval '30 days';
  end if;
  return query select v_appeler, v_accueillir, v_invitations,
    coalesce(v_appeler, 0) + coalesce(v_accueillir, 0) + coalesce(v_invitations, 0);
end;
$$;

create index if not exists attendances_church_visitor on public.attendances (church_id) where is_visitor and archived_at is null;

revoke all on function public.dashboard_weekly_presence(uuid, uuid, uuid, timestamptz),
  public.dashboard_monthly(uuid, uuid, timestamptz), public.dashboard_todo(uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.dashboard_weekly_presence(uuid, uuid, uuid, timestamptz),
  public.dashboard_monthly(uuid, uuid, timestamptz), public.dashboard_todo(uuid, timestamptz) to authenticated;
