-- Lot 26 · « Moi » : le parcours du mois (V06-22), les éléments enregistrés et la fiche modifiable (V06-25).
-- Tout est PERSONNEL : chaque fonction travaille sur la personne connectée (aucun paramètre de personne).

-- ---------------------------------------------------------------------------
-- 1. Enregistrés (V06-25) : un verset, un message reçu, un programme. Un signet personnel : la personne le retire
--    elle-même (journalisé par l'audit). La cible doit lui être visible au moment de l'enregistrer.
-- ---------------------------------------------------------------------------
create table public.saved_items (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  person_id uuid not null,
  kind text not null check (kind in ('verse', 'message', 'service')),
  verse_locale text,
  verse_day smallint,
  message_id uuid references public.messages (id) on delete cascade,
  service_id uuid references public.services (id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((kind = 'verse') = (verse_day is not null and verse_locale is not null)),
  check ((kind = 'message') = (message_id is not null)),
  check ((kind = 'service') = (service_id is not null)),
  foreign key (verse_locale, verse_day) references public.daily_verses (locale, day_of_year),
  foreign key (community_id, church_id) references kairo.churches (community_id, id),
  foreign key (community_id, person_id) references public.persons (community_id, id)
);
create unique index saved_items_unique on public.saved_items
  (person_id, church_id, kind, verse_locale, verse_day, message_id, service_id) nulls not distinct;
create index saved_items_church on public.saved_items (community_id, church_id);
create index saved_items_message on public.saved_items (message_id);
create index saved_items_service on public.saved_items (service_id);
alter table public.saved_items enable row level security;
revoke all on public.saved_items from public, anon, authenticated, service_role;
grant select on public.saved_items to authenticated;
create policy saved_items_select_own on public.saved_items for select to authenticated
  using (person_id = public.current_person_id(community_id) and public.my_session_is_active());
create trigger audit after insert or update or delete on public.saved_items
  for each row execute function public.audit_trigger('masque');

-- La personne connectée, membre actif de cette église, avec une session valide
create function private.me_in_church(p_church uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_person_id(c.community_id)
  from kairo.churches c
  where c.id = p_church and public.my_session_is_active() and public.is_church_member(p_church);
$$;

-- Un programme qui concerne la personne : toute l'église, ou un de ses groupes (comme l'agenda, V06-14)
create function private.service_concerns(p_service uuid, p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.services s
    where s.id = p_service and s.archived_at is null and (
      s.audience = 'church' or exists (
        select 1 from public.group_members g
        join public.memberships m on m.id = g.membership_id and m.archived_at is null
        where m.person_id = p_person and g.status = 'active' and g.group_id = s.audience_id)));
$$;

create function public.save_item(p_church uuid, p_kind text, p_verse_day integer default null,
  p_message uuid default null, p_service uuid default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := private.me_in_church(p_church);
  v_community uuid;
  v_locale text;
  v_id uuid;
begin
  if v_person is null then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  select c.community_id, coalesce(nullif(co.default_locale, ''), 'fr') into v_community, v_locale
  from kairo.churches c join kairo.communities co on co.id = c.community_id where c.id = p_church;
  if p_kind = 'verse' then
    if p_message is not null or p_service is not null
       or not exists (select 1 from public.daily_verses v where v.locale = v_locale and v.day_of_year = p_verse_day) then
      raise exception 'Verset inconnu' using errcode = 'check_violation';
    end if;
  elsif p_kind = 'message' then
    if p_verse_day is not null or p_service is not null or not exists (
      select 1 from public.message_recipients r join public.messages m on m.id = r.message_id
      where r.message_id = p_message and r.person_id = v_person and m.church_id = p_church
        and m.status = 'sent' and m.archived_at is null) then
      raise exception 'Message introuvable' using errcode = 'insufficient_privilege';
    end if;
  elsif p_kind = 'service' then
    if p_verse_day is not null or p_message is not null or not exists (
      select 1 from public.services s where s.id = p_service and s.church_id = p_church)
      or not private.service_concerns(p_service, v_person) then
      raise exception 'Programme introuvable' using errcode = 'insufficient_privilege';
    end if;
  else
    raise exception 'Type inconnu' using errcode = 'check_violation';
  end if;
  insert into public.saved_items (community_id, church_id, person_id, kind, verse_locale, verse_day, message_id, service_id)
  values (v_community, p_church, v_person, p_kind, case when p_kind = 'verse' then v_locale end,
          case when p_kind = 'verse' then p_verse_day end, p_message, p_service)
  on conflict (person_id, church_id, kind, verse_locale, verse_day, message_id, service_id) do nothing
  returning id into v_id;
  if v_id is null then
    select s.id into v_id from public.saved_items s
    where s.person_id = v_person and s.church_id = p_church and s.kind = p_kind
      and s.verse_day is not distinct from (case when p_kind = 'verse' then p_verse_day end)
      and s.message_id is not distinct from p_message and s.service_id is not distinct from p_service;
  end if;
  return v_id;
end;
$$;

create function public.unsave_item(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.saved_items s
  where s.id = p_id and s.person_id = public.current_person_id(s.community_id) and public.my_session_is_active();
  if not found then
    raise exception 'Élément introuvable' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

-- Ce que la personne a enregistré, avec de quoi l'afficher. Un message retiré ou un programme qui ne la concerne
-- plus n'apparaît plus (le signet reste, sans rien révéler).
create function public.my_saved_items(p_church uuid)
returns table (id uuid, kind text, title text, detail text, at timestamptz, verse_day integer, message_id uuid,
  service_id uuid, saved_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.kind,
         coalesce(v.text, m.title, sv.title),
         coalesce(v.reference, sv.location),
         coalesce(m.sent_at, sv.starts_at),
         s.verse_day, s.message_id, s.service_id, s.created_at
  from public.saved_items s
  left join public.daily_verses v on s.kind = 'verse' and v.locale = s.verse_locale and v.day_of_year = s.verse_day
  left join public.messages m on s.kind = 'message' and m.id = s.message_id and m.status = 'sent' and m.archived_at is null
  left join public.services sv on s.kind = 'service' and sv.id = s.service_id and sv.archived_at is null
    and private.service_concerns(sv.id, s.person_id)
  where s.church_id = p_church and s.person_id = private.me_in_church(p_church)
    and (v.day_of_year is not null or m.id is not null or sv.id is not null)
  order by s.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- 2. Le parcours (V06-22) : le mois en bref (dimanches passés du mois, présences ces dimanches-là, versets gardés ce
--    mois-ci), les 12 dernières semaines (comme « Ma série »), et de quoi suggérer la prochaine étape selon le statut
--    (étapes exigées par l'église, V05-08 ; tribu ; départements).
-- ---------------------------------------------------------------------------
create function public.my_journey(p_church uuid, p_as_of timestamptz default now())
returns table (
  status public.membership_status,
  has_tribe boolean,
  departments integer,
  requirements jsonb,
  completed_steps text[],
  month_start date,
  month_sundays integer,
  month_presences integer,
  month_saved_verses integer,
  last_weeks text[],
  last_week_ends date[]
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select private.me_in_church(p_church) as id),
  c as (
    select ch.timezone, ch.community_id, date_trunc('month', p_as_of at time zone ch.timezone)::date as debut,
           (p_as_of at time zone ch.timezone)::date as today
    from kairo.churches ch where ch.id = p_church
  ),
  m as (
    select mb.* from public.memberships mb, me
    where mb.person_id = me.id and mb.church_id = p_church and mb.archived_at is null
  ),
  sundays as (
    select d::date as jour from c, generate_series(c.debut, c.today, interval '1 day') d
    where extract(isodow from d) = 7
  ),
  last12 as (
    select array_agg(w.status order by w.week_end) as statuses, array_agg(w.week_end order by w.week_end) as ends
    from (select w.* from me, private.streak_weeks(me.id, p_church, p_as_of) w order by w.week_end desc limit 12) w
  )
  select m.status,
         exists (select 1 from public.group_members g join public.tribes t on t.id = g.group_id and t.archived_at is null
                 where g.membership_id = m.id and g.group_type = 'tribe' and g.status = 'active'),
         (select count(*)::integer from public.group_members g join public.departments d on d.id = g.group_id
          and d.archived_at is null where g.membership_id = m.id and g.group_type = 'department' and g.status = 'active'),
         coalesce((select s.membership_requirements from public.church_settings s where s.church_id = p_church), '[]'::jsonb),
         coalesce((select array_agg(st.step_key order by st.step_key) from public.membership_steps st
                   where st.membership_id = m.id and st.archived_at is null), array[]::text[]),
         c.debut,
         (select count(*)::integer from sundays),
         (select count(*)::integer from sundays su where exists (
            select 1 from public.attendances a join public.services s on s.id = a.service_id and s.archived_at is null
            where a.person_id = m.person_id and a.archived_at is null and a.community_id = c.community_id
              and (s.starts_at at time zone c.timezone)::date = su.jour)),
         (select count(*)::integer from public.saved_items si where si.person_id = m.person_id
            and si.church_id = p_church and si.kind = 'verse'
            and (si.created_at at time zone c.timezone)::date >= c.debut),
         l.statuses, l.ends
  from m cross join c cross join last12 l
  where public.has_module(p_church, 'presences');
$$;

-- ---------------------------------------------------------------------------
-- 3. La fiche modifiable (V06-25) : prénom, nom, sexe, date de naissance, téléphone. Le courriel sert à la connexion :
--    il ne se change pas ici. Les contraintes de persons vérifient les valeurs ; l'audit garde l'ancienne fiche.
-- ---------------------------------------------------------------------------
create function public.update_my_profile(p_community uuid, p_first_name text, p_last_name text,
  p_sex text default null, p_birth_date date default null, p_phone text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id(p_community);
begin
  if v_person is null or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if p_birth_date is not null and p_birth_date > current_date then
    raise exception 'Date de naissance dans le futur' using errcode = 'check_violation';
  end if;
  update public.persons
  set first_name = btrim(p_first_name), last_name = btrim(p_last_name), sex = p_sex, birth_date = p_birth_date,
      phone = nullif(btrim(p_phone), '')
  where id = v_person and anonymized_at is null;
end;
$$;

-- La fiche de la personne connectée, pour l'onglet « Fiche » (avec ses groupes et ses églises)
create function public.my_profile(p_church uuid)
returns table (first_name text, last_name text, sex text, birth_date date, email text, phone text, tribe text,
  departments text[], churches jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select p.first_name, p.last_name, p.sex, p.birth_date, p.email, p.phone,
         (select t.name from public.group_members g join public.tribes t on t.id = g.group_id and t.archived_at is null
          join public.memberships m on m.id = g.membership_id
          where m.person_id = p.id and m.church_id = p_church and m.archived_at is null
            and g.group_type = 'tribe' and g.status = 'active' order by t.name limit 1),
         coalesce((select array_agg(d.name order by d.name) from public.group_members g
          join public.departments d on d.id = g.group_id and d.archived_at is null
          join public.memberships m on m.id = g.membership_id
          where m.person_id = p.id and m.church_id = p_church and m.archived_at is null
            and g.group_type = 'department' and g.status = 'active'), array[]::text[]),
         coalesce((select jsonb_agg(jsonb_build_object('name', ch.name, 'status', m.status, 'home', m.is_home_church,
            'joined_at', m.joined_at) order by m.is_home_church desc, ch.name)
          from public.memberships m join kairo.churches ch on ch.id = m.church_id
          where m.person_id = p.id and m.archived_at is null), '[]'::jsonb)
  from public.persons p
  where p.id = private.me_in_church(p_church) and p.anonymized_at is null;
$$;

-- Une fiche supprimée (Loi 25) : ses éléments enregistrés s'effacent avec elle
create function private.forget_saved_on_erasure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.saved_items where person_id = new.id;
  return new;
end;
$$;
create trigger forget_saved_on_erasure after update of anonymized_at on public.persons
  for each row when (old.anonymized_at is null and new.anonymized_at is not null)
  execute function private.forget_saved_on_erasure();

revoke all on function private.me_in_church(uuid), private.service_concerns(uuid, uuid),
  private.forget_saved_on_erasure() from public, anon, authenticated, service_role;
revoke all on function public.save_item(uuid, text, integer, uuid, uuid), public.unsave_item(uuid),
  public.my_saved_items(uuid), public.my_journey(uuid, timestamptz),
  public.update_my_profile(uuid, text, text, text, date, text), public.my_profile(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.save_item(uuid, text, integer, uuid, uuid), public.unsave_item(uuid),
  public.my_saved_items(uuid), public.my_journey(uuid, timestamptz),
  public.update_my_profile(uuid, text, text, text, date, text), public.my_profile(uuid) to authenticated;
