-- Lot 22 · Annonces côté fidèle, rappel des anniversaires, direct (V06-09 à V06-12). Règle 12 : jamais modifiée une fois
-- fusionnée.
--
-- 1. Le direct (décision 21, cahier 4.7) : l'église enregistre ses plateformes (live_platforms, VIDES au départ : saisies
--    au lancement dans /admin, jamais par la console) ; l'équipe média appuie sur « On est en direct » (start_live) :
--    une séance (live_sessions) et une notification à chaque fidèle qui a un compte. Une séance oubliée ouverte n'est
--    plus « en direct » après 6 heures. Module « live » vérifié par la base (règle 11).
-- 2. Les anniversaires (cahier 4.6) : chaque jour, à partir de 7 h dans le fuseau de l'église, une notification au
--    responsable de tribu ou de département pour chaque membre de son groupe dont c'est l'anniversaire. Ni l'année ni
--    l'âge ne sont montrés. Module « birthdays ». Le 29 février se fête le 28 les années non bissextiles.
-- 3. Les annonces côté fidèle (V06-09) : my_messages (les messages reçus, avec le public en clair) et mark_message_read
--    (la lecture du message et de sa notification).
-- 4. Le centre de notifications accepte ces deux nouvelles sources (« live », « birthday ») : my_notifications est
--    recréée avec leurs colonnes.

-- ---------------------------------------------------------------------------
-- 1. Les plateformes du direct
-- ---------------------------------------------------------------------------
create table public.live_platforms (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 40),
  -- Un lien public de la plateforme, en https seulement (jamais javascript: ni http:)
  url text not null check (url ~ '^https://[^[:space:]/?#]+\.[^[:space:]/?#]+([/?#][^[:space:]]*)?$' and length(url) <= 500),
  position integer not null default 0 check (position between 0 and 99),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  unique (community_id, church_id, id)
);
create unique index live_platforms_name_idx on public.live_platforms (church_id, lower(btrim(name)))
  where archived_at is null;
create index live_platforms_community_idx on public.live_platforms (community_id);

create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  started_by uuid not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  ended_by uuid,
  platform_ids uuid[] not null check (cardinality(platform_ids) between 1 and 20),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, started_by) references public.persons (community_id, id) on delete restrict,
  foreign key (community_id, ended_by) references public.persons (community_id, id) on delete restrict,
  unique (community_id, church_id, id),
  check (ended_at is null or ended_at >= started_at),
  check (ended_by is null or ended_at is not null)
);
-- Une seule séance ouverte par église : deux appuis en même temps ne lancent pas deux directs
create unique index live_sessions_open_idx on public.live_sessions (church_id) where ended_at is null;
create index live_sessions_church_idx on public.live_sessions (church_id, started_at desc);
create index live_sessions_community_idx on public.live_sessions (community_id);
create index live_sessions_started_by_idx on public.live_sessions (started_by);
create index live_sessions_ended_by_idx on public.live_sessions (ended_by);

alter table public.live_platforms enable row level security;
alter table public.live_sessions enable row level security;

-- Qui gère le direct : l'équipe média, le pasteur, le super admin ; session active, module actif, aal2 (has_role)
create function public.can_manage_live(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.my_session_is_active()
    and public.has_module(p_church, 'live')
    and public.has_role(p_church, array['media', 'pastor', 'super_admin']::public.app_role[]);
$$;
-- Le direct est visible par les fidèles de l'église (connexion par code : pas d'aal2), module actif
create function public.can_read_live(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_module(p_church, 'live') and public.is_church_member(p_church);
$$;

create policy live_platforms_select_members on public.live_platforms
  for select to authenticated
  using (archived_at is null and (select public.can_read_live(church_id)));
create policy live_platforms_select_managers on public.live_platforms
  for select to authenticated
  using ((select public.can_manage_live(church_id)));
create policy live_sessions_select_members on public.live_sessions
  for select to authenticated
  using ((select public.can_read_live(church_id)));

-- Règle 1 : GRANT explicite, lecture seulement ; les écritures passent par les fonctions ci-dessous
revoke all on public.live_platforms, public.live_sessions from public, anon, authenticated, service_role;
grant select on public.live_platforms, public.live_sessions to authenticated;

create trigger audit after insert or update or delete on public.live_platforms
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.live_sessions
  for each row execute function public.audit_trigger();

-- Ajouter (p_id nul) ou modifier une plateforme
create function public.save_live_platform(
  p_church uuid, p_name text, p_url text, p_position integer, p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_id uuid;
begin
  if not coalesce(public.can_manage_live(p_church), false) then
    raise exception 'Gestion du direct non autorisée' using errcode = 'insufficient_privilege';
  end if;
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  if p_id is null then
    insert into public.live_platforms (community_id, church_id, name, url, position)
    values (v_community, p_church, btrim(p_name), btrim(p_url), coalesce(p_position, 0))
    returning id into v_id;
  else
    update public.live_platforms p
    set name = btrim(p_name), url = btrim(p_url), position = coalesce(p_position, p.position)
    where p.id = p_id and p.church_id = p_church and p.archived_at is null
    returning p.id into v_id;
    if v_id is null then
      raise exception 'Plateforme introuvable' using errcode = 'no_data_found';
    end if;
  end if;
  return v_id;
end;
$$;

-- Retirer une plateforme : archivée (règle 5), jamais effacée ; les séances passées gardent son identifiant
create function public.archive_live_platform(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select p.church_id into v_church from public.live_platforms p where p.id = p_id and p.archived_at is null;
  if v_church is null or not coalesce(public.can_manage_live(v_church), false) then
    raise exception 'Plateforme introuvable ou non autorisée' using errcode = 'insufficient_privilege';
  end if;
  update public.live_platforms set archived_at = now() where id = p_id;
end;
$$;

-- La séance en cours : ouverte et commencée depuis moins de 6 heures (un oubli d'arrêt ne laisse pas « en direct »)
create function public.current_live_session(p_church uuid)
returns table (id uuid, started_at timestamptz, platform_ids uuid[])
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.started_at, s.platform_ids
  from public.live_sessions s
  where s.church_id = p_church and s.ended_at is null and s.started_at > now() - interval '6 hours'
    and (public.can_read_live(p_church) or public.can_manage_live(p_church));
$$;

-- « On est en direct » : la séance et la notification à chaque fidèle qui a un compte. Appuyer deux fois ne lance
-- pas deux directs et n'envoie pas deux notifications : la séance en cours est rendue telle quelle.
create function public.start_live(p_church uuid, p_platforms uuid[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_person uuid;
  v_platforms uuid[];
  v_id uuid;
begin
  if not coalesce(public.can_manage_live(p_church), false) then
    raise exception 'Lancement du direct non autorisé' using errcode = 'insufficient_privilege';
  end if;
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  v_person := public.current_person_id(v_community);
  select array_agg(distinct p.id) into v_platforms
  from public.live_platforms p
  where p.church_id = p_church and p.archived_at is null and p.id = any (coalesce(p_platforms, '{}'));
  if v_platforms is null or cardinality(v_platforms) <> cardinality(array(select distinct unnest(p_platforms))) then
    raise exception 'Plateformes invalides' using errcode = 'check_violation';
  end if;

  -- Une séance oubliée (plus de 6 heures) est fermée à sa limite, sans auteur d'arrêt
  update public.live_sessions s set ended_at = s.started_at + interval '6 hours'
  where s.church_id = p_church and s.ended_at is null and s.started_at <= now() - interval '6 hours';

  insert into public.live_sessions (community_id, church_id, started_by, platform_ids)
  values (v_community, p_church, v_person, v_platforms)
  on conflict (church_id) where ended_at is null do nothing
  returning id into v_id;
  if v_id is null then
    select s.id into v_id from public.live_sessions s where s.church_id = p_church and s.ended_at is null;
    return v_id;
  end if;

  insert into public.notifications (community_id, church_id, person_id, kind, live_session_id)
  select v_community, p_church, m.person_id, 'live', v_id
  from public.memberships m
  join public.persons p on p.id = m.person_id
  where m.church_id = p_church and m.archived_at is null and m.status not in ('transferred', 'left')
    and p.user_id is not null and p.anonymized_at is null
  on conflict do nothing;
  return v_id;
end;
$$;

create function public.end_live(p_church uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
begin
  if not coalesce(public.can_manage_live(p_church), false) then
    raise exception 'Arrêt du direct non autorisé' using errcode = 'insufficient_privilege';
  end if;
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  update public.live_sessions s set ended_at = now(), ended_by = public.current_person_id(v_community)
  where s.church_id = p_church and s.ended_at is null;
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Les notifications : deux nouvelles sources
-- ---------------------------------------------------------------------------
alter table public.notifications add column live_session_id uuid;
alter table public.notifications add column birthday_membership_id uuid;
alter table public.notifications add column birthday_on date;
alter table public.notifications add constraint notifications_live_fkey
  foreign key (community_id, church_id, live_session_id) references public.live_sessions (community_id, church_id, id)
  on delete restrict;
alter table public.notifications add constraint notifications_birthday_fkey
  foreign key (community_id, church_id, birthday_membership_id)
  references public.memberships (community_id, church_id, id) on delete restrict;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (
  (kind = 'absence_alert' and absence_alert_id is not null and message_id is null and live_session_id is null
    and birthday_membership_id is null and birthday_on is null)
  or (kind = 'message' and message_id is not null and absence_alert_id is null and live_session_id is null
    and birthday_membership_id is null and birthday_on is null)
  or (kind = 'live' and live_session_id is not null and absence_alert_id is null and message_id is null
    and birthday_membership_id is null and birthday_on is null)
  or (kind = 'birthday' and birthday_membership_id is not null and birthday_on is not null
    and absence_alert_id is null and message_id is null and live_session_id is null)
);
create unique index notifications_live_person_idx on public.notifications (live_session_id, person_id)
  where live_session_id is not null;
create unique index notifications_birthday_person_idx
  on public.notifications (birthday_membership_id, birthday_on, person_id) where birthday_membership_id is not null;
create index notifications_birthday_membership_idx on public.notifications (birthday_membership_id);

-- La lecture : la sienne, et seulement si sa source lui est encore lisible (module actif, fiche active)
drop policy notifications_select_self on public.notifications;
create policy notifications_select_self on public.notifications for select to authenticated using (
  person_id = (select public.current_person_id(community_id)) and (
    (kind = 'absence_alert' and exists (
      select 1 from public.absence_alerts a where a.id = absence_alert_id and public.can_follow_absence(a.membership_id)))
    or (kind = 'message' and exists (
      select 1 from public.messages m where m.id = message_id and m.status = 'sent' and m.archived_at is null))
    or (kind = 'live' and public.has_module(church_id, 'live'))
    or (kind = 'birthday' and public.has_module(church_id, 'birthdays') and exists (
      select 1 from public.memberships m join public.persons p on p.id = m.person_id
      where m.id = birthday_membership_id and m.archived_at is null and p.anonymized_at is null))
  )
);

-- Le type de retour change : la fonction est recréée (même nom, mêmes droits)
drop function public.my_notifications(uuid);
create function public.my_notifications(p_community uuid)
returns table (
  id uuid,
  kind text,
  created_at timestamptz,
  read_at timestamptz,
  membership_id uuid,
  first_name text,
  last_name text,
  weeks_absent integer,
  message_id uuid,
  message_title text,
  live_session_id uuid,
  live_platforms text[],
  birthday_on date
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.created_at, n.read_at,
         coalesce(m.id, bm.id), coalesce(p.first_name, bp.first_name), coalesce(p.last_name, bp.last_name),
         a.weeks_absent, msg.id, msg.title,
         s.id,
         case when s.id is not null then array(
           select lp.name from public.live_platforms lp
           where lp.id = any (s.platform_ids) order by lp.position, lp.name) end,
         n.birthday_on
  from public.notifications n
  left join public.absence_alerts a on a.id = n.absence_alert_id
  left join public.memberships m on m.id = a.membership_id
  left join public.persons p on p.id = m.person_id
  left join public.messages msg on msg.id = n.message_id
  left join public.live_sessions s on s.id = n.live_session_id
  left join public.memberships bm on bm.id = n.birthday_membership_id
  left join public.persons bp on bp.id = bm.person_id
  where n.community_id = p_community
    and n.person_id = public.current_person_id(p_community)
    and public.my_session_is_active()
    and (
      (n.kind = 'absence_alert' and public.can_follow_absence(a.membership_id))
      or (n.kind = 'message' and msg.status = 'sent' and msg.archived_at is null)
      or (n.kind = 'live' and public.has_module(n.church_id, 'live'))
      or (n.kind = 'birthday' and public.has_module(n.church_id, 'birthdays')
          and bm.archived_at is null and bp.anonymized_at is null)
    )
  order by n.created_at desc, n.id
  limit 100;
$$;

-- ---------------------------------------------------------------------------
-- 3. Le rappel des anniversaires (tâche planifiée, toutes les heures ; une fois par jour et par personne)
-- ---------------------------------------------------------------------------
create function public.generate_birthday_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with c as (
    select ch.id as church_id, ch.community_id, (p_now at time zone ch.timezone)::date as today
    from kairo.churches ch
    join kairo.communities co on co.id = ch.community_id and co.status = 'active'
    where ch.archived_at is null
      and public.has_module(ch.id, 'birthdays')
      -- À partir de 7 h, heure de l'église : jamais une notification la nuit
      and extract(hour from (p_now at time zone ch.timezone)) >= 7
  ),
  fetes as (
    select c.community_id, c.church_id, c.today, m.id as membership_id, m.person_id
    from c
    join public.memberships m on m.church_id = c.church_id and m.archived_at is null
      and m.status not in ('transferred', 'left')
    join public.persons p on p.id = m.person_id and p.anonymized_at is null and p.birth_date is not null
    where (extract(month from p.birth_date) = extract(month from c.today)
           and extract(day from p.birth_date) = extract(day from c.today))
       -- Né un 29 février : fêté le 28 les années non bissextiles
       or (extract(month from p.birth_date) = 2 and extract(day from p.birth_date) = 29
           and extract(month from c.today) = 2 and extract(day from c.today) = 28
           and extract(day from (make_date(extract(year from c.today)::integer, 3, 1) - 1)) = 28)
  ),
  responsables as (
    select distinct f.community_id, f.church_id, f.today, f.membership_id, lm.person_id as leader_id
    from fetes f
    join public.group_members g on g.membership_id = f.membership_id and g.status = 'active'
    join public.member_roles r on r.church_id = f.church_id and r.archived_at is null
      and r.scope_type = g.group_type and r.scope_id = g.group_id
      and ((g.group_type = 'tribe' and r.role = 'tribe_leader')
           or (g.group_type = 'department' and r.role = 'dept_leader'))
    join public.memberships lm on lm.id = r.membership_id and lm.archived_at is null
    join public.persons lp on lp.id = lm.person_id and lp.anonymized_at is null
    where lm.person_id <> f.person_id
  )
  insert into public.notifications (community_id, church_id, person_id, kind, birthday_membership_id, birthday_on)
  select community_id, church_id, leader_id, 'birthday', membership_id, today
  from responsables
  on conflict do nothing;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

select cron.schedule('birthday-reminders', '7 * * * *', 'select public.generate_birthday_reminders()');

-- ---------------------------------------------------------------------------
-- 4. Les annonces côté fidèle (V06-09)
-- ---------------------------------------------------------------------------
-- Les messages reçus par la personne connectée (envoyés, non archivés, module Annonces actif), avec le public en clair
-- pour l'étiquette (« Toute l'église », le nom de la tribu…). p_message : un seul message (la page du message) ;
-- p_home_only : ceux que l'auteur affiche sur l'accueil, des 30 derniers jours.
create function public.my_messages(p_community uuid, p_message uuid default null, p_home_only boolean default false)
returns table (
  id uuid,
  church_id uuid,
  title text,
  body text,
  sent_at timestamptz,
  show_on_home boolean,
  target_type text,
  target_name text,
  read_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select msg.id, msg.church_id, msg.title, msg.body, msg.sent_at, msg.show_on_home,
         msg.audience -> 'cible' ->> 'type',
         coalesce(t.name, d.name),
         r.read_at
  from public.message_recipients r
  join public.messages msg on msg.id = r.message_id
  left join public.tribes t on msg.audience -> 'cible' ->> 'type' = 'tribe'
    and t.id::text = msg.audience -> 'cible' ->> 'id'
  left join public.departments d on msg.audience -> 'cible' ->> 'type' = 'department'
    and d.id::text = msg.audience -> 'cible' ->> 'id'
  where r.community_id = p_community
    and r.person_id = public.current_person_id(p_community)
    and public.my_session_is_active()
    and msg.status = 'sent' and msg.archived_at is null
    and public.has_module(msg.church_id, 'announcements')
    and (p_message is null or msg.id = p_message)
    and (not p_home_only or (msg.show_on_home and msg.sent_at > now() - interval '30 days'))
  order by msg.sent_at desc, msg.id
  limit 100;
$$;

-- Ouvrir un message : sa lecture, et celle de sa notification (la première date est gardée)
create function public.mark_message_read(p_message uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.message_recipients r set read_at = coalesce(r.read_at, now())
  where r.message_id = p_message and r.person_id = public.current_person_id(r.community_id)
    and public.my_session_is_active();
  if not found then
    raise exception 'Message introuvable' using errcode = 'insufficient_privilege';
  end if;
  update public.notifications n set read_at = coalesce(n.read_at, now())
  where n.message_id = p_message and n.person_id = public.current_person_id(n.community_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
revoke all on function public.can_manage_live(uuid), public.can_read_live(uuid),
  public.save_live_platform(uuid, text, text, integer, uuid), public.archive_live_platform(uuid),
  public.current_live_session(uuid), public.start_live(uuid, uuid[]), public.end_live(uuid),
  public.my_notifications(uuid), public.generate_birthday_reminders(timestamptz),
  public.my_messages(uuid, uuid, boolean), public.mark_message_read(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.can_manage_live(uuid), public.can_read_live(uuid),
  public.save_live_platform(uuid, text, text, integer, uuid), public.archive_live_platform(uuid),
  public.current_live_session(uuid), public.start_live(uuid, uuid[]), public.end_live(uuid),
  public.my_notifications(uuid), public.my_messages(uuid, uuid, boolean), public.mark_message_read(uuid)
  to authenticated;
