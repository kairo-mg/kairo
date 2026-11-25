-- Lot 25 · La carte de membre (V06-20) et la série de présences (V06-21, décision 17). Les badges : migration suivante.
--
-- La série : RIEN n'est stocké (décision 17). Une semaine (du lundi au dimanche, dans le fuseau de l'église) est
--   « présente » dès une présence pointée (jamais le direct : il n'écrit pas dans attendances) ;
--   « en attente » s'il s'agit de la semaine en cours sans présence encore (elle ne coupe pas la série) ;
--   « protégée » si une absence signalée ou une pause la couvre (réglage « excused_keeps ») : elle ne coupe pas la série
--      et ne la fait pas grandir ;
--   « sans culte » si l'église n'a eu aucun culte qui compte cette semaine-là (fermeture, vacances) : neutre aussi ;
--   « absente » sinon : la série repart de zéro, sans aucun message culpabilisant (règle 16).
-- La série est PRIVÉE : seule la personne lit la sienne (my_streak). Aucune fonction ne compare des personnes entre elles.

-- ---------------------------------------------------------------------------
-- Les réglages de la série (church_settings.streak, planche « badges-admin ») : ce qui compte, l'effet d'une absence
-- signalée, la pause maximale, les autres églises de la communauté. La désactivation est le module « streak »
-- (règle 11 : interface, serveur, RLS). Une clé inconnue ou une valeur hors liste est refusée par la base.
-- ---------------------------------------------------------------------------
alter table public.church_settings add constraint streak_settings_shape check (
  (streak - array['scope', 'excused_keeps', 'max_pause_weeks', 'other_churches']) = '{}'::jsonb
  and (not streak ? 'scope' or streak ->> 'scope' in ('all', 'sunday'))
  and (not streak ? 'excused_keeps' or jsonb_typeof(streak -> 'excused_keeps') = 'boolean')
  and (not streak ? 'max_pause_weeks' or (jsonb_typeof(streak -> 'max_pause_weeks') = 'number'
       and streak ->> 'max_pause_weeks' in ('2', '4', '8')))
  and (not streak ? 'other_churches' or jsonb_typeof(streak -> 'other_churches') = 'boolean')
);

-- Les réglages avec leurs valeurs par défaut (planche : tous les cultes, absence protégée, 4 semaines, autres églises)
create function private.streak_settings(p_church uuid)
returns table (scope text, excused_keeps boolean, max_pause_weeks integer, other_churches boolean, timezone text,
  community_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(s.streak ->> 'scope', 'all'),
         coalesce((s.streak ->> 'excused_keeps')::boolean, true),
         coalesce((s.streak ->> 'max_pause_weeks')::integer, 4),
         coalesce((s.streak ->> 'other_churches')::boolean, true),
         c.timezone,
         c.community_id
  from kairo.churches c
  left join public.church_settings s on s.church_id = c.id
  where c.id = p_church;
$$;

-- ---------------------------------------------------------------------------
-- Les semaines d'une personne dans une église, de sa première présence (dix ans au plus) à la semaine en cours,
-- et au moins les 12 dernières. week_end = le dimanche de la semaine.
-- ---------------------------------------------------------------------------
create function private.streak_weeks(p_person uuid, p_church uuid, p_as_of timestamptz)
returns table (week_end date, status text)
language sql
stable
security definer
set search_path = ''
as $$
  with cfg as (
    select st.*, (p_as_of at time zone st.timezone)::date as today
    from private.streak_settings(p_church) st
  ),
  bounds as (
    select cfg.*,
           cfg.today + ((7 - extract(isodow from cfg.today)::integer) % 7) as current_end
    from cfg
  ),
  -- Les cultes qui comptent : tous, ou le culte du dimanche de toute l'église (réglage « scope »)
  counted as (
    select s.id, s.church_id, s.community_id, (s.starts_at at time zone b.timezone)::date as day
    from public.services s cross join bounds b
    where s.archived_at is null
      and s.starts_at <= p_as_of
      and (b.scope = 'all' or (extract(isodow from s.starts_at at time zone b.timezone) = 7 and s.audience = 'church'))
  ),
  attended as (
    select distinct c.day
    from public.attendances a
    join counted c on c.id = a.service_id
    cross join bounds b
    where a.person_id = p_person
      and a.archived_at is null
      and (a.church_id = p_church or (b.other_churches and a.community_id = b.community_id))
  ),
  first_week as (
    select greatest(
             least(coalesce(min(at.day), b.current_end), b.current_end - 7 * 11),
             b.current_end - 7 * 520
           ) as first_day
    from bounds b left join attended at on true
    group by b.current_end
  ),
  weeks as (
    select (g)::date as week_end
    from bounds b cross join first_week f,
         generate_series(f.first_day + ((7 - extract(isodow from f.first_day)::integer) % 7), b.current_end,
                         interval '7 days') g
  )
  select w.week_end,
    case
      when exists (select 1 from attended at where at.day between w.week_end - 6 and w.week_end) then 'present'
      when w.week_end = b.current_end then 'pending'
      when b.excused_keeps and (
        exists (select 1 from public.absence_notices n
                join public.memberships m on m.id = n.membership_id
                where n.person_id = p_person and m.church_id = p_church and n.archived_at is null
                  and n.starts_on <= w.week_end and n.ends_on >= w.week_end - 6)
        or exists (select 1 from public.streak_pauses p
                   where p.person_id = p_person and p.church_id = p_church and p.archived_at is null
                     and p.starts_on <= w.week_end and p.ends_on >= w.week_end - 6)
      ) then 'excused'
      when not exists (select 1 from counted c where c.church_id = p_church
                       and c.day between w.week_end - 6 and w.week_end) then 'none'
      else 'absent'
    end
  from weeks w cross join bounds b
  order by w.week_end;
$$;

-- ---------------------------------------------------------------------------
-- La série d'une personne : la suite actuelle, la lampe (présente cette semaine), le record et ses dates
-- (premier et dernier dimanche), « de retour » (la lampe se rallume après une coupure).
-- ---------------------------------------------------------------------------
create function private.streak(p_person uuid, p_church uuid, p_as_of timestamptz default now())
returns table (current_weeks integer, lit boolean, record_weeks integer, record_from date, record_to date,
  welcome_back boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  w record;
  run integer := 0;
  run_from date;
  best integer := 0;
  best_from date;
  best_to date;
  seen_present boolean := false;
  broke boolean := false;
  last_status text;
begin
  for w in select * from private.streak_weeks(p_person, p_church, p_as_of) loop
    last_status := w.status;
    if w.status = 'present' then
      if run = 0 then
        run_from := w.week_end;
        broke := seen_present;
      end if;
      run := run + 1;
      seen_present := true;
      if run > best then
        best := run;
        best_from := run_from;
        best_to := w.week_end;
      end if;
    elsif w.status = 'absent' then
      run := 0;
    end if;
  end loop;
  return query select run, coalesce(last_status = 'present', false), best, best_from, best_to,
    coalesce(last_status = 'present', false) and run = 1 and broke;
end;
$$;

-- ---------------------------------------------------------------------------
-- Les pauses (fondation du lot 14) : la personne lit les siennes ; elle les crée et les arrête par fonctions.
-- ---------------------------------------------------------------------------
grant select on public.streak_pauses to authenticated;
create policy streak_pauses_select_own on public.streak_pauses for select to authenticated
  using (person_id = public.current_person_id(community_id) and archived_at is null
         and public.my_session_is_active());

-- La personne connectée, si elle peut voir sa série dans cette église (membre actif, session valide, module actif)
create function private.streak_person(p_church uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_person_id(c.community_id)
  from kairo.churches c
  where c.id = p_church and public.my_session_is_active() and public.is_church_member(p_church)
    and public.has_module(p_church, 'presences') and public.has_module(p_church, 'streak');
$$;

-- « Ma série » : une ligne (ou aucune si la série n'est pas ouverte à la personne)
create function public.my_streak(p_church uuid, p_as_of timestamptz default now())
returns table (
  current_weeks integer,
  lit boolean,
  record_weeks integer,
  record_from date,
  record_to date,
  welcome_back boolean,
  last_weeks text[],
  last_week_ends date[],
  scope text,
  excused_keeps boolean,
  max_pause_weeks integer,
  other_churches boolean,
  pause_until date,
  today date
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select private.streak_person(p_church) as id),
  cfg as (select * from private.streak_settings(p_church)),
  last12 as (
    select array_agg(w.status order by w.week_end) as statuses, array_agg(w.week_end order by w.week_end) as ends
    from (select * from me, private.streak_weeks(me.id, p_church, p_as_of) order by week_end desc limit 12) w
  )
  select s.current_weeks, s.lit, s.record_weeks, s.record_from, s.record_to, s.welcome_back,
         l.statuses, l.ends, cfg.scope, cfg.excused_keeps, cfg.max_pause_weeks, cfg.other_churches,
         (select max(p.ends_on) from public.streak_pauses p
          where p.person_id = me.id and p.church_id = p_church and p.archived_at is null
            and p.ends_on >= (p_as_of at time zone cfg.timezone)::date
            and p.starts_on <= (p_as_of at time zone cfg.timezone)::date),
         (p_as_of at time zone cfg.timezone)::date
  from me cross join cfg cross join last12 l
  cross join lateral private.streak(me.id, p_church, p_as_of) s
  where me.id is not null;
$$;

-- Mettre la série en pause pour un voyage : à partir d'aujourd'hui, jusqu'au jour choisi (la pause maximale de
-- l'église). Une pause à la fois ; jamais dans le passé (une pause ne rattrape pas une semaine déjà absente).
create function public.pause_my_streak(p_church uuid, p_until date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.streak_person(p_church);
  v_cfg record;
  v_today date;
  v_id uuid;
begin
  if v_person is null then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  select * into v_cfg from private.streak_settings(p_church);
  if not v_cfg.excused_keeps then
    raise exception 'Les pauses ne sont pas ouvertes dans cette église' using errcode = 'check_violation';
  end if;
  v_today := (now() at time zone v_cfg.timezone)::date;
  if p_until is null or p_until < v_today or p_until - v_today + 1 > 7 * v_cfg.max_pause_weeks then
    raise exception 'Date de retour hors des limites' using errcode = 'check_violation';
  end if;
  -- Un verrou par personne : deux appuis simultanés ne créent pas deux pauses
  perform pg_advisory_xact_lock(hashtextextended(v_person::text || p_church::text, 25));
  if exists (select 1 from public.streak_pauses p where p.person_id = v_person and p.church_id = p_church
             and p.archived_at is null and p.ends_on >= v_today) then
    raise exception 'Une pause est déjà en cours' using errcode = 'unique_violation';
  end if;
  insert into public.streak_pauses (community_id, church_id, person_id, starts_on, ends_on)
  values (v_cfg.community_id, p_church, v_person, v_today, p_until)
  returning id into v_id;
  return v_id;
end;
$$;

-- Reprendre : la pause en cours s'arrête hier (les jours passés restent protégés) ; une pause qui commence
-- aujourd'hui est archivée (jamais effacée, règle 5).
create function public.resume_my_streak(p_church uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.streak_person(p_church);
  v_today date;
begin
  if v_person is null then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  select (now() at time zone st.timezone)::date into v_today from private.streak_settings(p_church) st;
  update public.streak_pauses set archived_at = now()
  where person_id = v_person and church_id = p_church and archived_at is null
    and ends_on >= v_today and starts_on >= v_today;
  update public.streak_pauses set ends_on = v_today - 1
  where person_id = v_person and church_id = p_church and archived_at is null
    and ends_on >= v_today and starts_on < v_today;
end;
$$;

-- ---------------------------------------------------------------------------
-- V06-20 · La carte de membre : nom, statut, tribu, date d'arrivée, église. Sa propre carte seulement.
-- ---------------------------------------------------------------------------
create function public.my_member_card(p_church uuid)
returns table (
  first_name text,
  last_name text,
  status public.membership_status,
  tribe_name text,
  joined_at timestamptz,
  church_name text,
  timezone text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.first_name, p.last_name, m.status,
         (select t.name from public.group_members g
          join public.tribes t on t.id = g.group_id and t.archived_at is null
          where g.membership_id = m.id and g.group_type = 'tribe' and g.status = 'active'
          order by t.name limit 1),
         m.joined_at, c.name, c.timezone
  from kairo.churches c
  join public.persons p on p.id = public.current_person_id(c.community_id)
  join public.memberships m on m.person_id = p.id and m.church_id = c.id and m.archived_at is null
  where c.id = p_church and public.my_session_is_active() and p.anonymized_at is null;
$$;

-- Une fiche supprimée (Loi 25, décision 16) : ses pauses s'effacent avec elle
create function private.forget_streak_on_erasure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.streak_pauses where person_id = new.id;
  return new;
end;
$$;
create trigger forget_streak_on_erasure after update of anonymized_at on public.persons
  for each row when (old.anonymized_at is null and new.anonymized_at is not null)
  execute function private.forget_streak_on_erasure();

revoke all on function private.streak_settings(uuid), private.streak_weeks(uuid, uuid, timestamptz),
  private.streak(uuid, uuid, timestamptz), private.streak_person(uuid), private.forget_streak_on_erasure()
  from public, anon, authenticated, service_role;
revoke all on function public.my_streak(uuid, timestamptz), public.pause_my_streak(uuid, date),
  public.resume_my_streak(uuid), public.my_member_card(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.my_streak(uuid, timestamptz), public.pause_my_streak(uuid, date),
  public.resume_my_streak(uuid), public.my_member_card(uuid) to authenticated;
