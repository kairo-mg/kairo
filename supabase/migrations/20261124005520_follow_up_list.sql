-- V05-05 · Écran « Fidèles à suivre » (planche « suivi-admin », cahier 4.5) : pour le pasteur et le responsable de
-- tribu, les personnes de LEUR périmètre à appeler (alerte d'absence ouverte, V05-01) ou à accueillir (nouveau venu
-- arrivé depuis moins de 30 jours), avec un état tiré du journal des visites et appels (V05-04) :
--   to_call (à appeler) · to_welcome (à accueillir) · call_done (appel fait) · visit_done (visite notée).
--
--   follow_up_list(église) : une PROJECTION minimale (nom, tribu, motif, depuis quand, état, date du dernier contact).
--                            Jamais le contenu d'une note ni d'une visite (V05-03, V05-04 : lecture journalisée ailleurs).
--                            Le dernier contact n'est montré qu'à qui peut lire le journal des visites.
--   close_absence_alert(appartenance) : « Clore » le suivi d'une absence (les alertes ouvertes passent à « done »).
-- Mêmes droits que les alertes (can_follow_absence : module Suivi pastoral, session active, aal2, pasteur ou
-- responsable de la tribu de la personne). Règle 12 : jamais modifiée une fois fusionnée.

create function public.follow_up_list(p_church uuid)
returns table (
  membership_id uuid,
  first_name text,
  last_name text,
  tribe_name text,
  reason text,
  weeks_absent integer,
  since date,
  state text,
  last_contact_on date
)
language sql
stable
security definer
set search_path = ''
as $$
  with suivis as (
    -- Absences : une ligne par personne, même si plusieurs responsables ont reçu l'alerte
    select a.membership_id, 'absence'::text as reason, max(a.weeks_absent) as weeks_absent,
           min(a.created_for_date) as since
    from public.absence_alerts a
    where a.church_id = p_church and a.status = 'open'
    group by a.membership_id
    union all
    -- Nouveaux venus des 30 derniers jours, sans alerte d'absence ouverte
    select m.id, 'newcomer', null, (m.joined_at at time zone c.timezone)::date
    from public.memberships m
    join kairo.churches c on c.id = m.church_id
    where m.church_id = p_church and m.status = 'newcomer' and m.archived_at is null
      and m.joined_at >= now() - interval '30 days'
      and not exists (select 1 from public.absence_alerts a where a.membership_id = m.id and a.status = 'open')
  ),
  visibles as (
    select s.* from suivis s where public.can_follow_absence(s.membership_id)
  ),
  contacts as (
    select distinct on (v.membership_id) v.membership_id, v.kind, v.happened_on
    from public.pastoral_visits v
    join visibles s on s.membership_id = v.membership_id
    where v.happened_on >= s.since and public.can_access_pastoral_visits(v.membership_id)
    order by v.membership_id, v.happened_on desc, v.created_at desc
  )
  select s.membership_id, p.first_name, p.last_name, t.name, s.reason, s.weeks_absent, s.since,
         case
           when ct.kind = 'visit' then 'visit_done'
           when ct.kind = 'call' then 'call_done'
           when s.reason = 'absence' then 'to_call'
           else 'to_welcome'
         end,
         ct.happened_on
  from visibles s
  join public.memberships m on m.id = s.membership_id
  join public.persons p on p.id = m.person_id
  left join public.group_members g
    on g.membership_id = m.id and g.group_type = 'tribe' and g.status = 'active'
  left join public.tribes t on t.id = g.group_id and t.archived_at is null
  left join contacts ct on ct.membership_id = s.membership_id
  order by (ct.kind is not null), s.since, p.last_name, p.first_name;
$$;

create function public.close_absence_alert(p_membership uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not public.can_follow_absence(p_membership) then
    raise exception 'Suivi réservé au pasteur et au responsable de la tribu' using errcode = 'insufficient_privilege';
  end if;
  update public.absence_alerts set status = 'done'
  where membership_id = p_membership and status = 'open';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.follow_up_list(uuid), public.close_absence_alert(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.follow_up_list(uuid), public.close_absence_alert(uuid) to authenticated;
