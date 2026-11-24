-- Lot 24 · Notifications Web Push (V06-18, décision 7). Règle 12 : jamais modifiée une fois fusionnée.
--
-- 1. push_subscriptions : les appareils de la personne (un abonnement Web Push par navigateur : endpoint et clés). Une
--    personne peut en avoir plusieurs ; un appareil n'appartient qu'à la dernière personne qui s'y est abonnée (téléphone
--    partagé). Écrits par la personne elle-même (save_push_subscription, remove_push_subscription), lus par elle seule.
--    Un abonnement que le service de notifications déclare expiré (404 ou 410) est supprimé (finish_push_deliveries).
-- 2. notification_preferences : par type (annonces de l'église, messages de mes groupes, début du direct, alertes des
--    responsables) et heures calmes (22 h à 7 h par défaut, dans le fuseau de l'église ; le direct peut passer si la
--    personne l'accepte). Sans ligne, les valeurs par défaut s'appliquent (tout est permis, heures calmes actives).
-- 3. push_deliveries : la file d'envoi. Chaque notification créée (quelle que soit sa source : message, direct,
--    anniversaire, alerte d'absence, avis d'accès) y entre par un déclencheur. claim_push_deliveries (clé secrète
--    seulement) écarte ce qui ne doit pas partir (type refusé, aucun appareil, trop ancien), REPORTE ce qui tombe dans
--    les heures calmes jusqu'à leur fin, et prend un lot (verrou « skip locked ») ; finish_push_deliveries note le
--    résultat (trois essais au plus). Le texte se construit dans l'application, dans la langue de la personne.
-- 4. Avis d'accès sensible (décision 21) : l'accord ou le retrait d'un accès aux notes ou aux dons, et l'attribution
--    d'un rôle sensible (pasteur, trésorier, responsable de tribu, pasteur principal), créent aussi une notification à la
--    personne concernée et au pasteur principal, en plus du courriel de 0.5.0. Ces avis ne se désactivent pas.
-- 5. Le réveil de la file : toutes les deux minutes, pg_cron appelle la route de l'application (pg_net) s'il reste
--    quelque chose à envoyer. L'adresse et le secret sont dans le coffre de la base (Vault : push_queue_url,
--    push_queue_secret) ; sans eux, rien n'est appelé (base locale, tests).

-- ---------------------------------------------------------------------------
-- 1. Les appareils
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  person_id uuid not null,
  -- L'adresse du service de notifications du navigateur (Apple, Google, Mozilla) : https seulement
  endpoint text not null unique check (endpoint ~ '^https://[^[:space:]/?#]+/[^[:space:]]*$' and length(endpoint) <= 1000),
  -- Les clés du navigateur (base64url) : la clé publique P-256 (65 octets) et le secret d'authentification (16 octets)
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{86,88}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22,24}$'),
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict
);
create index push_subscriptions_person_idx on public.push_subscriptions (person_id);
create index push_subscriptions_church_idx on public.push_subscriptions (community_id, church_id);

alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_select_self on public.push_subscriptions for select to authenticated
  using (person_id = (select public.current_person_id(community_id)));
-- Règle 1 : lecture de SES appareils seulement ; les écritures passent par les fonctions ci-dessous
revoke all on public.push_subscriptions from public, anon, authenticated, service_role;
grant select on public.push_subscriptions to authenticated;
-- L'adresse d'un appareil vaut un droit d'envoi : masquée dans le journal
create trigger audit after insert or update or delete on public.push_subscriptions
  for each row execute function public.audit_trigger('masque');

-- ---------------------------------------------------------------------------
-- 2. Les préférences
-- ---------------------------------------------------------------------------
create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  person_id uuid not null,
  announcements boolean not null default true,
  groups boolean not null default true,
  live boolean not null default true,
  alerts boolean not null default true,
  quiet_hours boolean not null default true,
  quiet_start time not null default '22:00',
  quiet_end time not null default '07:00',
  live_during_quiet boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (church_id, person_id),
  check (quiet_start <> quiet_end),
  check (extract(second from quiet_start) = 0 and extract(second from quiet_end) = 0),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict
);
create index notification_preferences_person_idx on public.notification_preferences (person_id);
create index notification_preferences_community_idx on public.notification_preferences (community_id);

alter table public.notification_preferences enable row level security;
create policy notification_preferences_select_self on public.notification_preferences for select to authenticated
  using (person_id = (select public.current_person_id(community_id)));
revoke all on public.notification_preferences from public, anon, authenticated, service_role;
grant select on public.notification_preferences to authenticated;
create trigger audit after insert or update or delete on public.notification_preferences
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 3. Les avis d'accès sensible dans le centre de notifications
-- ---------------------------------------------------------------------------
alter table public.notifications add column access_grant_id uuid references public.sensitive_access_grants (id)
  on delete restrict;
alter table public.notifications add column member_role_id uuid references public.member_roles (id)
  on delete restrict;
alter table public.notifications add column notice_action text check (notice_action in ('granted', 'revoked'));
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
  or (kind = 'access_notice' and access_grant_id is not null and notice_action is not null
    and absence_alert_id is null and message_id is null and live_session_id is null
    and birthday_membership_id is null and birthday_on is null)
  or (kind = 'role_notice' and member_role_id is not null and notice_action = 'granted'
    and absence_alert_id is null and message_id is null and live_session_id is null
    and birthday_membership_id is null and birthday_on is null)
);
alter table public.notifications add constraint notifications_notice_columns_check check (
  (kind in ('access_notice', 'role_notice')) = (notice_action is not null)
  and (access_grant_id is null or kind = 'access_notice')
  and (member_role_id is null or kind = 'role_notice')
);
create unique index notifications_access_person_idx
  on public.notifications (access_grant_id, notice_action, person_id) where access_grant_id is not null;
create unique index notifications_role_person_idx
  on public.notifications (member_role_id, person_id) where member_role_id is not null;
create index notifications_access_grant_idx on public.notifications (access_grant_id);
create index notifications_member_role_idx on public.notifications (member_role_id);

-- Qui reçoit un avis : la personne concernée et le ou les pasteurs principaux actifs de l'église (une seule fois chacun)
create function private.notice_recipients(p_church uuid, p_person uuid)
returns table (person_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p_person
  union
  select m.person_id
  from public.member_roles r
  join public.memberships m on m.id = r.membership_id and m.archived_at is null
  where r.church_id = p_church and r.is_lead and r.archived_at is null;
$$;

create function private.notify_access_grant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action text;
  v_person uuid;
begin
  if tg_op = 'INSERT' then
    v_action := 'granted';
  elsif old.revoked_at is null and new.revoked_at is not null then
    v_action := 'revoked';
  else
    return new;
  end if;
  select m.person_id into v_person from public.memberships m where m.id = new.grantee_membership_id;
  insert into public.notifications (community_id, church_id, person_id, kind, access_grant_id, notice_action)
  select new.community_id, new.church_id, r.person_id, 'access_notice', new.id, v_action
  from private.notice_recipients(new.church_id, v_person) r
  on conflict do nothing;
  return new;
end;
$$;
create trigger notify_access_grant after insert or update of revoked_at on public.sensitive_access_grants
  for each row execute function private.notify_access_grant();

create function private.notify_role_grant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
begin
  if new.archived_at is not null or not (public.is_sensitive_role(new.role) or new.is_lead) then
    return new;
  end if;
  if tg_op = 'UPDATE' and (old.is_lead or not new.is_lead) then
    return new;
  end if;
  select m.person_id into v_person from public.memberships m where m.id = new.membership_id;
  insert into public.notifications (community_id, church_id, person_id, kind, member_role_id, notice_action)
  select new.community_id, new.church_id, r.person_id, 'role_notice', new.id, 'granted'
  from private.notice_recipients(new.church_id, v_person) r
  on conflict do nothing;
  return new;
end;
$$;
create trigger notify_role_grant after insert or update of is_lead on public.member_roles
  for each row execute function private.notify_role_grant();

-- La lecture : la sienne, et seulement si sa source lui est encore lisible. Un avis d'accès reste lisible : il parle
-- d'elle ou de son église (pasteur principal).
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
    or kind in ('access_notice', 'role_notice')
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
  birthday_on date,
  notice_action text,
  notice_subject text,
  notice_role text,
  notice_scope text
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
         n.birthday_on,
         n.notice_action,
         case when n.kind in ('access_notice', 'role_notice') then np.first_name || ' ' || np.last_name end,
         case when r.is_lead then 'lead_pastor' else r.role::text end,
         g.scope
  from public.notifications n
  left join public.absence_alerts a on a.id = n.absence_alert_id
  left join public.memberships m on m.id = a.membership_id
  left join public.persons p on p.id = m.person_id
  left join public.messages msg on msg.id = n.message_id
  left join public.live_sessions s on s.id = n.live_session_id
  left join public.memberships bm on bm.id = n.birthday_membership_id
  left join public.persons bp on bp.id = bm.person_id
  left join public.sensitive_access_grants g on g.id = n.access_grant_id
  left join public.member_roles r on r.id = n.member_role_id
  left join public.memberships nm on nm.id = coalesce(g.grantee_membership_id, r.membership_id)
  left join public.persons np on np.id = nm.person_id
  where n.community_id = p_community
    and n.person_id = public.current_person_id(p_community)
    and public.my_session_is_active()
    and (
      (n.kind = 'absence_alert' and public.can_follow_absence(a.membership_id))
      or (n.kind = 'message' and msg.status = 'sent' and msg.archived_at is null)
      or (n.kind = 'live' and public.has_module(n.church_id, 'live'))
      or (n.kind = 'birthday' and public.has_module(n.church_id, 'birthdays')
          and bm.archived_at is null and bp.anonymized_at is null)
      or n.kind in ('access_notice', 'role_notice')
    )
  order by n.created_at desc, n.id
  limit 100;
$$;
revoke all on function public.my_notifications(uuid) from public, anon, authenticated, service_role;
grant execute on function public.my_notifications(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. La file d'envoi
-- ---------------------------------------------------------------------------
create table public.push_deliveries (
  id uuid primary key default gen_random_uuid(),
  -- Une notification effacée (suppression d'une fiche, Loi 25) emporte son envoi
  notification_id uuid not null unique references public.notifications (id) on delete cascade,
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  person_id uuid not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0 check (attempts between 0 and 10),
  -- Reportée jusqu'à la fin des heures calmes
  not_before timestamptz,
  claimed_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict
);
create index push_deliveries_waiting_idx on public.push_deliveries (created_at)
  where status in ('pending', 'sending');
create index push_deliveries_person_idx on public.push_deliveries (person_id);
create index push_deliveries_church_idx on public.push_deliveries (community_id, church_id);

-- Aucune politique, aucun droit : seules les fonctions de la file (clé secrète) y touchent. Journalisée comme les envois
-- des courriels (message_recipients) : qui a reçu quoi, quand.
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from public, anon, authenticated, service_role;
create trigger audit after insert or update or delete on public.push_deliveries
  for each row execute function public.audit_trigger();

create function private.enqueue_push_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.push_deliveries (notification_id, community_id, church_id, person_id)
  values (new.id, new.community_id, new.church_id, new.person_id);
  return new;
end;
$$;
create trigger enqueue_push_delivery after insert on public.notifications
  for each row execute function private.enqueue_push_delivery();

-- Le type de préférence d'une notification (null : un avis qui ne se désactive pas)
create function private.push_category(p_kind text, p_message uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_kind = 'message' then (
      select case when msg.audience -> 'cible' ->> 'type' = 'church' then 'announcements' else 'groups' end
      from public.messages msg where msg.id = p_message)
    when p_kind = 'live' then 'live'
    when p_kind in ('absence_alert', 'birthday') then 'alerts'
    else null
  end;
$$;

-- La fin des heures calmes en cours à l'instant donné, ou null si l'instant n'y est pas. Une plage peut passer minuit
-- (22 h à 7 h) ; les heures sont celles du fuseau de l'église.
create function public.quiet_hours_end(p_now timestamptz, p_timezone text, p_start time, p_end time)
returns timestamptz
language plpgsql
stable
set search_path = ''
as $$
declare
  v_local timestamp := p_now at time zone p_timezone;
  v_time time := v_local::time;
  v_end timestamp;
begin
  if p_start < p_end then
    if v_time < p_start or v_time >= p_end then return null; end if;
  elsif v_time < p_start and v_time >= p_end then
    return null;
  end if;
  v_end := v_local::date + p_end;
  if v_end <= v_local then v_end := v_end + interval '1 day'; end if;
  return v_end at time zone p_timezone;
end;
$$;

create function public.claim_push_deliveries(p_limit integer default 50, p_now timestamptz default now())
returns table (
  notification_id uuid,
  kind text,
  community_id uuid,
  locale text,
  church_name text,
  message_id uuid,
  message_title text,
  live_platforms text[],
  first_name text,
  last_name text,
  weeks_absent integer,
  birthday_on date,
  notice_action text,
  notice_subject text,
  notice_role text,
  notice_scope text,
  subscriptions jsonb
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- a. Écartées : trop anciennes (un direct après 3 heures, le reste après un jour), personne sans appareil, type
  --    refusé dans ses préférences, ou source qui n'existe plus pour elle (message retiré, fiche anonymisée)
  update public.push_deliveries d set status = 'skipped', finished_at = p_now, claimed_at = null
  from public.notifications n
  left join public.notification_preferences pr on pr.church_id = n.church_id and pr.person_id = n.person_id
  left join public.messages msg on msg.id = n.message_id
  left join public.persons pe on pe.id = n.person_id
  where d.notification_id = n.id
    and (d.status = 'pending' or (d.status = 'sending' and d.claimed_at < p_now - interval '15 minutes'))
    and (
      d.created_at < p_now - interval '1 day'
      or (n.kind = 'live' and d.created_at < p_now - interval '3 hours')
      or pe.anonymized_at is not null
      or (n.kind = 'message' and (msg.status <> 'sent' or msg.archived_at is not null))
      or not exists (select 1 from public.push_subscriptions s where s.person_id = n.person_id)
      or case private.push_category(n.kind, n.message_id)
           when 'announcements' then not coalesce(pr.announcements, true)
           when 'groups' then not coalesce(pr.groups, true)
           when 'live' then not coalesce(pr.live, true)
           when 'alerts' then not coalesce(pr.alerts, true)
           else false
         end
    );

  -- b. Reportées : dans les heures calmes de la personne (sauf un avis d'accès, et le direct si elle l'accepte)
  update public.push_deliveries d
  set not_before = public.quiet_hours_end(p_now, c.timezone, coalesce(pr.quiet_start, '22:00'),
                                          coalesce(pr.quiet_end, '07:00'))
  from public.notifications n
  join kairo.churches c on c.id = n.church_id
  left join public.notification_preferences pr on pr.church_id = n.church_id and pr.person_id = n.person_id
  where d.notification_id = n.id
    and d.status = 'pending' and (d.not_before is null or d.not_before <= p_now)
    and coalesce(pr.quiet_hours, true)
    and private.push_category(n.kind, n.message_id) is not null
    and not (n.kind = 'live' and coalesce(pr.live_during_quiet, false))
    and public.quiet_hours_end(p_now, c.timezone, coalesce(pr.quiet_start, '22:00'),
                               coalesce(pr.quiet_end, '07:00')) is not null;

  -- c. Le lot : les plus anciennes d'abord ; deux traitements en même temps ne prennent jamais la même
  return query
  with lot as (
    select d.notification_id
    from public.push_deliveries d
    where (d.status = 'pending' and (d.not_before is null or d.not_before <= p_now))
       or (d.status = 'sending' and d.claimed_at < p_now - interval '15 minutes')
    order by d.created_at, d.notification_id
    limit least(greatest(coalesce(p_limit, 50), 1), 200)
    for update skip locked
  ), pris as (
    update public.push_deliveries d
    set status = 'sending', claimed_at = p_now, attempts = d.attempts + 1
    from lot
    where d.notification_id = lot.notification_id
    returning d.notification_id
  )
  select n.id, n.kind, n.community_id, co.default_locale, c.name,
         msg.id, msg.title,
         case when s.id is not null then array(
           select lp.name from public.live_platforms lp
           where lp.id = any (s.platform_ids) order by lp.position, lp.name) end,
         coalesce(p.first_name, bp.first_name), coalesce(p.last_name, bp.last_name),
         a.weeks_absent, n.birthday_on,
         n.notice_action,
         case when n.kind in ('access_notice', 'role_notice') then np.first_name || ' ' || np.last_name end,
         case when r.is_lead then 'lead_pastor' else r.role::text end,
         g.scope,
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)
                                    order by ps.created_at)
                   from public.push_subscriptions ps where ps.person_id = n.person_id), '[]'::jsonb)
  from pris
  join public.notifications n on n.id = pris.notification_id
  join kairo.churches c on c.id = n.church_id
  join kairo.communities co on co.id = n.community_id
  left join public.absence_alerts a on a.id = n.absence_alert_id
  left join public.memberships m on m.id = a.membership_id
  left join public.persons p on p.id = m.person_id
  left join public.messages msg on msg.id = n.message_id
  left join public.live_sessions s on s.id = n.live_session_id
  left join public.memberships bm on bm.id = n.birthday_membership_id
  left join public.persons bp on bp.id = bm.person_id
  left join public.sensitive_access_grants g on g.id = n.access_grant_id
  left join public.member_roles r on r.id = n.member_role_id
  left join public.memberships nm on nm.id = coalesce(g.grantee_membership_id, r.membership_id)
  left join public.persons np on np.id = nm.person_id;
end;
$$;

create function public.finish_push_deliveries(p_sent uuid[], p_failed uuid[], p_expired_endpoints text[])
returns void
language sql
security definer
set search_path = ''
as $$
  -- Un appareil que le service déclare expiré (404, 410) est supprimé : il ne recevra plus rien
  delete from public.push_subscriptions s where s.endpoint = any (coalesce(p_expired_endpoints, '{}'));
  update public.push_deliveries d
  set status = 'sent', finished_at = now(), claimed_at = null
  where d.notification_id = any (coalesce(p_sent, '{}')) and d.status = 'sending';
  -- Un échec repart dans la file, sauf au troisième essai
  update public.push_deliveries d
  set status = case when d.attempts >= 3 then 'failed' else 'pending' end,
      finished_at = case when d.attempts >= 3 then now() end, claimed_at = null
  where d.notification_id = any (coalesce(p_failed, '{}')) and d.status = 'sending';
$$;

-- ---------------------------------------------------------------------------
-- 5. Ce que fait la personne : ses appareils et ses préférences
-- ---------------------------------------------------------------------------
-- Enregistre l'appareil de la personne connectée pour une église dont elle est membre. Le même appareil déjà enregistré
-- (même endpoint) passe à elle : c'est la dernière personne connectée sur ce téléphone qui reçoit. Dix appareils au
-- plus : le plus ancien est retiré. Renvoie l'identifiant de l'abonnement (gardé dans un cookie pour la déconnexion).
create function public.save_push_subscription(p_church uuid, p_endpoint text, p_p256dh text, p_auth text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_person uuid;
  v_id uuid;
begin
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  v_person := public.current_person_id(v_community);
  if v_person is null or not public.my_session_is_active() or not public.is_church_member(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  insert into public.push_subscriptions (community_id, church_id, person_id, endpoint, p256dh, auth)
  values (v_community, p_church, v_person, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set community_id = excluded.community_id, church_id = excluded.church_id, person_id = excluded.person_id,
        p256dh = excluded.p256dh, auth = excluded.auth, created_at = now()
  returning id into v_id;
  delete from public.push_subscriptions s
  where s.person_id = v_person and s.id in (
    select s2.id from public.push_subscriptions s2 where s2.person_id = v_person
    order by s2.created_at desc, s2.id offset 10);
  return v_id;
end;
$$;

-- Retire un appareil de la personne connectée (par son endpoint ou par l'identifiant gardé dans le cookie). Retirer un
-- appareil qui n'est pas le sien ne fait rien.
create function public.remove_push_subscription(p_endpoint text default null, p_id uuid default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions s
  where (s.endpoint = p_endpoint or s.id = p_id)
    and s.person_id = public.current_person_id(s.community_id);
  return found;
end;
$$;

create function public.my_notification_preferences(p_church uuid)
returns table (
  announcements boolean,
  groups boolean,
  live boolean,
  alerts boolean,
  quiet_hours boolean,
  quiet_start time,
  quiet_end time,
  live_during_quiet boolean,
  devices integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(pr.announcements, true), coalesce(pr.groups, true), coalesce(pr.live, true),
         coalesce(pr.alerts, true), coalesce(pr.quiet_hours, true), coalesce(pr.quiet_start, '22:00'),
         coalesce(pr.quiet_end, '07:00'), coalesce(pr.live_during_quiet, false),
         (select count(*)::integer from public.push_subscriptions s where s.person_id = me.id)
  from (select public.current_person_id(c.community_id) as id from kairo.churches c where c.id = p_church) me
  left join public.notification_preferences pr on pr.church_id = p_church and pr.person_id = me.id
  where me.id is not null and public.is_church_member(p_church);
$$;

create function public.set_my_notification_preferences(
  p_church uuid,
  p_announcements boolean,
  p_groups boolean,
  p_live boolean,
  p_alerts boolean,
  p_quiet_hours boolean,
  p_quiet_start time,
  p_quiet_end time,
  p_live_during_quiet boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_person uuid;
begin
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  v_person := public.current_person_id(v_community);
  if v_person is null or not public.my_session_is_active() or not public.is_church_member(p_church) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  insert into public.notification_preferences (community_id, church_id, person_id, announcements, groups, live,
    alerts, quiet_hours, quiet_start, quiet_end, live_during_quiet)
  values (v_community, p_church, v_person, p_announcements, p_groups, p_live, p_alerts, p_quiet_hours,
    p_quiet_start, p_quiet_end, p_live_during_quiet)
  on conflict (church_id, person_id) do update
    set announcements = excluded.announcements, groups = excluded.groups, live = excluded.live,
        alerts = excluded.alerts, quiet_hours = excluded.quiet_hours, quiet_start = excluded.quiet_start,
        quiet_end = excluded.quiet_end, live_during_quiet = excluded.live_during_quiet, updated_at = now();
end;
$$;

-- Une fiche supprimée (Loi 25, décision 16) : ses appareils et ses préférences s'effacent avec elle
create function private.forget_push_on_erasure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions where person_id = new.id;
  delete from public.notification_preferences where person_id = new.id;
  return new;
end;
$$;
create trigger forget_push_on_erasure after update of anonymized_at on public.persons
  for each row when (old.anonymized_at is null and new.anonymized_at is not null)
  execute function private.forget_push_on_erasure();

-- ---------------------------------------------------------------------------
-- 6. Le réveil de la file (pg_cron + pg_net)
-- ---------------------------------------------------------------------------
create extension if not exists pg_net;

create function private.request_push_queue()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select ds.decrypted_secret into v_url from vault.decrypted_secrets ds where ds.name = 'push_queue_url';
  select ds.decrypted_secret into v_secret from vault.decrypted_secrets ds where ds.name = 'push_queue_secret';
  if v_url is null or v_secret is null then return false; end if;
  if not exists (
    select 1 from public.push_deliveries d
    where (d.status = 'pending' and (d.not_before is null or d.not_before <= now()))
       or (d.status = 'sending' and d.claimed_at < now() - interval '15 minutes')
  ) then
    return false;
  end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  return true;
end;
$$;

select cron.schedule('push-deliveries', '*/2 * * * *', 'select private.request_push_queue()');

-- ---------------------------------------------------------------------------
-- 7. Droits
-- ---------------------------------------------------------------------------
revoke all on function private.notice_recipients(uuid, uuid), private.notify_access_grant(),
  private.notify_role_grant(), private.enqueue_push_delivery(), private.forget_push_on_erasure(), private.push_category(text, uuid),
  private.request_push_queue()
  from public, anon, authenticated, service_role;
revoke all on function public.quiet_hours_end(timestamptz, text, time, time),
  public.claim_push_deliveries(integer, timestamptz), public.finish_push_deliveries(uuid[], uuid[], text[]),
  public.save_push_subscription(uuid, text, text, text), public.remove_push_subscription(text, uuid),
  public.my_notification_preferences(uuid),
  public.set_my_notification_preferences(uuid, boolean, boolean, boolean, boolean, boolean, time, time, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.save_push_subscription(uuid, text, text, text),
  public.remove_push_subscription(text, uuid), public.my_notification_preferences(uuid),
  public.set_my_notification_preferences(uuid, boolean, boolean, boolean, boolean, boolean, time, time, boolean)
  to authenticated;
-- La file : la clé secrète seulement (la route de l'application, lib/push/file.ts)
grant execute on function public.claim_push_deliveries(integer, timestamptz),
  public.finish_push_deliveries(uuid[], uuid[], text[]) to service_role;
