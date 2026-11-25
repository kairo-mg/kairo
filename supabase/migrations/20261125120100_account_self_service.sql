-- Lot 26 · V06-26 · Réglages de la personne (Loi 25) : qui voit son anniversaire, télécharger ses données, supprimer son
-- compte. La suppression réutilise EXACTEMENT la procédure de V05-11 (décision 16 : « la suppression anonymise ») :
-- ses étapes passent dans private.erase_person, appelée par le super admin (delete_person_loi25, inchangée pour lui)
-- et par la personne elle-même (delete_my_account). Règle 12 : la migration de V05-11 n'est pas modifiée ; la fonction
-- est remplacée ici, à l'identique pour le super admin.

-- ---------------------------------------------------------------------------
-- 1. Qui voit mon anniversaire : mes responsables (tribu, départements) ou personne. Le rappel de V06-10 en tient compte.
-- ---------------------------------------------------------------------------
alter table public.persons add column birthday_visibility text not null default 'leaders'
  check (birthday_visibility in ('leaders', 'nobody'));

create function public.set_my_birthday_visibility(p_community uuid, p_visibility text)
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
  update public.persons set birthday_visibility = p_visibility where id = v_person;
end;
$$;

create or replace function public.generate_birthday_reminders(p_now timestamptz default now())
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
    -- V06-26 : la personne peut choisir que personne ne soit prévenu
    join public.persons p on p.id = m.person_id and p.anonymized_at is null and p.birth_date is not null
      and p.birthday_visibility = 'leaders'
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

-- ---------------------------------------------------------------------------
-- 2. La procédure de suppression (V05-11), commune aux deux chemins. Les vérifications d'autorité restent dans
--    chaque fonction publique ; ici, les garde-fous communs (ni rôle, ni enfants à charge) et les six étapes.
-- ---------------------------------------------------------------------------
create function private.erase_person(p_person uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.persons;
  v_memberships uuid[];
  v_marker constant jsonb := '{"anonymise": true}'::jsonb;
begin
  select * into v_person from public.persons where id = p_person;
  if v_person.id is null or v_person.anonymized_at is not null then
    raise exception 'Cette fiche est déjà supprimée' using errcode = 'check_violation';
  end if;
  select array_agg(m.id) into v_memberships from public.memberships m where m.person_id = v_person.id;

  if exists (select 1 from public.member_roles r where r.membership_id = any (v_memberships) and r.archived_at is null) then
    raise exception 'Cette personne a encore un rôle : le lui retirer d''abord' using errcode = 'foreign_key_violation';
  end if;
  if exists (
    select 1 from public.households h
    join public.household_members hm on hm.household_id = h.id and hm.relation = 'child' and hm.archived_at is null
    where h.responsible_person_id = v_person.id and h.archived_at is null
  ) then
    raise exception 'Cette personne est responsable d''un foyer avec des enfants' using errcode = 'foreign_key_violation';
  end if;

  -- 1. Données de suivi : effacées, sauf les notes gardées par le pasteur principal
  delete from public.pastoral_notes where membership_id = any (v_memberships) and not legal_hold;
  update public.pastoral_notes set restricted = true where membership_id = any (v_memberships) and legal_hold;
  delete from public.pastoral_visits where membership_id = any (v_memberships);
  delete from public.absence_notices where membership_id = any (v_memberships);
  -- Les notifications et alertes à son sujet, et celles qu'elle a reçues (si elle a été responsable)
  delete from public.notifications n
  where n.person_id = v_person.id
     or n.absence_alert_id in (select a.id from public.absence_alerts a where a.membership_id = any (v_memberships));
  delete from public.absence_alerts where membership_id = any (v_memberships) or for_person_id = v_person.id;
  update public.member_cards set revoked_at = now() where membership_id = any (v_memberships) and revoked_at is null;

  -- 2. Appartenances archivées, groupes quittés
  perform set_config('kairo.status_reason', 'archive', true);
  update public.memberships set status = 'left', archived_at = now(), heard_from = null
  where id = any (v_memberships) and archived_at is null;
  update public.memberships set heard_from = null where id = any (v_memberships);
  perform set_config('kairo.status_reason', '', true);
  update public.group_members set status = 'left', decided_at = now()
  where membership_id = any (v_memberships) and status in ('pending', 'active');

  -- 3. La fiche anonyme (les déclencheurs effacent appareils, préférences, pauses, badges, enregistrés)
  update public.persons
  set first_name = 'Personne', last_name = 'anonyme', email = null, phone = null, birth_date = null, sex = null,
      user_id = null, anonymized_at = now()
  where id = v_person.id;

  -- 4. Les invitations à son adresse
  if v_person.email is not null then
    update public.invitations
    set email = 'supprime-' || left(replace(id::text, '-', ''), 12) || '@anonyme.invalid',
        first_name = 'Personne', last_name = 'anonyme'
    where email = v_person.email and community_id = v_person.community_id;
    update public.member_invitations
    set email = 'supprime-' || left(replace(id::text, '-', ''), 12) || '@anonyme.invalid'
    where email = v_person.email and community_id = v_person.community_id;
  end if;

  -- 5. Le compte, s'il ne sert à aucune autre fiche (une autre communauté de la même cellule)
  if v_person.user_id is not null
     and not exists (select 1 from public.persons p where p.user_id = v_person.user_id) then
    delete from auth.users where id = v_person.user_id;
  end if;

  -- 6. Le journal : les valeurs qui la décrivent sont effacées, la trace reste
  perform set_config('kairo.loi25_redaction', 'on', true);
  update public.audit_log a
  set before = case when a.before is null then null else v_marker end,
      after = case when a.after is null then null else v_marker end,
      masked = true
  where a.community_id = v_person.community_id
    and (a.before is not null or a.after is not null)
    and (a.before is distinct from v_marker or a.after is distinct from v_marker)
    and (
      (a.table_name = 'persons' and a.row_id = v_person.id)
      or (v_person.email is not null and (a.before::text ilike '%' || v_person.email || '%'
                                          or a.after::text ilike '%' || v_person.email || '%'))
      or (v_person.phone is not null and (a.before::text like '%' || v_person.phone || '%'
                                          or a.after::text like '%' || v_person.phone || '%'))
    );
  perform set_config('kairo.loi25_redaction', '', true);
end;
$$;

-- Le super admin (V05-11) : mêmes vérifications qu'avant, puis la procédure commune
create or replace function public.delete_person_loi25(p_membership uuid, p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
  v_person public.persons;
begin
  select * into v_membership from public.memberships where id = p_membership;
  if v_membership.id is null
     or not public.has_role(v_membership.church_id, array['super_admin']::public.app_role[]) then
    raise exception 'Seul le super admin de l''église supprime une fiche' using errcode = 'insufficient_privilege';
  end if;
  select * into v_person from public.persons where id = v_membership.person_id;
  if v_person.anonymized_at is not null then
    raise exception 'Cette fiche est déjà supprimée' using errcode = 'check_violation';
  end if;
  if public.normalize_full_name(p_confirmation)
     <> public.normalize_full_name(v_person.first_name || ' ' || v_person.last_name) then
    raise exception 'La confirmation ne correspond pas au nom de la personne' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.memberships m
    where m.person_id = v_person.id and m.church_id <> v_membership.church_id and m.archived_at is null
  ) then
    raise exception 'Cette personne appartient encore à une autre église' using errcode = 'foreign_key_violation';
  end if;
  perform private.erase_person(v_person.id);
end;
$$;

-- La personne elle-même (V06-26) : sa session, son nom complet tapé en confirmation (vérifié ici), la case « je
-- comprends » vérifiée par le serveur. Toute sa fiche dans la communauté, toutes églises comprises. Une personne qui a
-- un rôle ou des enfants à charge est refusée (elle s'adresse à son église).
create function public.delete_my_account(p_community uuid, p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person public.persons;
begin
  select * into v_person from public.persons where id = public.current_person_id(p_community);
  if v_person.id is null or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  if public.normalize_full_name(p_confirmation)
     <> public.normalize_full_name(v_person.first_name || ' ' || v_person.last_name) then
    raise exception 'La confirmation ne correspond pas à votre nom' using errcode = 'check_violation';
  end if;
  perform private.erase_person(v_person.id);
end;
$$;

-- Ce qui empêche la personne de supprimer elle-même son compte (l'écran l'explique avant de demander)
create function public.my_account_deletion_blockers(p_community uuid)
returns table (has_role boolean, has_children boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.member_roles r join public.memberships m on m.id = r.membership_id
                 where m.person_id = p.id and r.archived_at is null),
         exists (select 1 from public.households h
                 join public.household_members hm on hm.household_id = h.id and hm.relation = 'child' and hm.archived_at is null
                 where h.responsible_person_id = p.id and h.archived_at is null)
  from public.persons p
  where p.id = public.current_person_id(p_community) and public.my_session_is_active();
$$;

-- ---------------------------------------------------------------------------
-- 3. Télécharger mes données (Loi 25, droit d'accès) : tout ce qui concerne la personne, SAUF les notes et les visites
--    pastorales (elles appartiennent à l'église ; fiche V06-26, à valider avec le juriste). Jamais les clés d'un appareil.
-- ---------------------------------------------------------------------------
create function public.my_data_export(p_community uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    select p.* from public.persons p
    where p.id = public.current_person_id(p_community) and public.my_session_is_active() and p.anonymized_at is null
  ),
  mb as (select m.* from public.memberships m, me where m.person_id = me.id)
  select jsonb_build_object(
    'generated_at', now(),
    'person', (select jsonb_build_object('first_name', me.first_name, 'last_name', me.last_name, 'email', me.email,
      'phone', me.phone, 'birth_date', me.birth_date, 'sex', me.sex, 'locale', me.locale,
      'birthday_visibility', me.birthday_visibility, 'created_at', me.created_at) from me),
    'memberships', coalesce((select jsonb_agg(jsonb_build_object('church', ch.name, 'status', mb.status,
      'home_church', mb.is_home_church, 'joined_at', mb.joined_at, 'heard_from', mb.heard_from,
      'consent_version', mb.consent_version, 'consent_at', mb.consent_at, 'email_announcements', mb.email_announcements,
      'email_announcements_changed_at', mb.email_announcements_changed_at, 'archived_at', mb.archived_at)
      order by mb.joined_at) from mb join kairo.churches ch on ch.id = mb.church_id), '[]'::jsonb),
    'status_history', coalesce((select jsonb_agg(jsonb_build_object('church', ch.name, 'from', h.old_status,
      'to', h.new_status, 'changed_at', h.changed_at) order by h.changed_at)
      from public.membership_status_history h join mb on mb.id = h.membership_id
      join kairo.churches ch on ch.id = h.church_id), '[]'::jsonb),
    'membership_steps', coalesce((select jsonb_agg(jsonb_build_object('step', s.step_key, 'completed_on', s.completed_on)
      order by s.completed_on) from public.membership_steps s join mb on mb.id = s.membership_id
      where s.archived_at is null), '[]'::jsonb),
    'groups', coalesce((select jsonb_agg(jsonb_build_object('type', g.group_type,
      'name', coalesce(t.name, d.name), 'status', g.status, 'requested_at', g.requested_at) order by g.requested_at)
      from public.group_members g join mb on mb.id = g.membership_id
      left join public.tribes t on g.group_type = 'tribe' and t.id = g.group_id
      left join public.departments d on g.group_type = 'department' and d.id = g.group_id), '[]'::jsonb),
    'roles', coalesce((select jsonb_agg(jsonb_build_object('role', r.role, 'is_lead', r.is_lead,
      'granted_at', r.granted_at, 'archived_at', r.archived_at) order by r.granted_at)
      from public.member_roles r join mb on mb.id = r.membership_id), '[]'::jsonb),
    'household', coalesce((select jsonb_agg(jsonb_build_object('first_name', cp.first_name, 'last_name', cp.last_name,
      'birth_date', cp.birth_date, 'relation', hm.relation, 'parental_consent_at', hm.parental_consent_at))
      from public.households h, me
      join public.household_members hm on true
      join public.persons cp on cp.id = hm.person_id
      where h.responsible_person_id = me.id and hm.household_id = h.id and h.archived_at is null
        and hm.archived_at is null and hm.person_id <> me.id), '[]'::jsonb),
    'attendances', coalesce((select jsonb_agg(jsonb_build_object('church', ch.name, 'service', s.title,
      'starts_at', s.starts_at, 'method', a.method, 'recorded_at', a.recorded_at) order by s.starts_at)
      from public.attendances a, me
      join public.services s on true join kairo.churches ch on true
      where a.person_id = me.id and a.archived_at is null and s.id = a.service_id and ch.id = a.church_id), '[]'::jsonb),
    'absence_notices', coalesce((select jsonb_agg(jsonb_build_object('kind', n.kind, 'starts_on', n.starts_on,
      'ends_on', n.ends_on, 'archived_at', n.archived_at) order by n.starts_on)
      from public.absence_notices n, me where n.person_id = me.id), '[]'::jsonb),
    'streak_pauses', coalesce((select jsonb_agg(jsonb_build_object('starts_on', sp.starts_on, 'ends_on', sp.ends_on,
      'archived_at', sp.archived_at) order by sp.starts_on)
      from public.streak_pauses sp, me where sp.person_id = me.id), '[]'::jsonb),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('badge', br.name, 'awarded_at', ba.awarded_at))
      from public.badge_awards ba, me join public.badge_rules br on true
      where ba.person_id = me.id and br.id = ba.badge_rule_id and ba.archived_at is null), '[]'::jsonb),
    'messages_received', coalesce((select jsonb_agg(jsonb_build_object('title', m.title, 'sent_at', m.sent_at,
      'read_at', r.read_at) order by m.sent_at)
      from public.message_recipients r, me join public.messages m on true
      where r.person_id = me.id and m.id = r.message_id), '[]'::jsonb),
    'saved_items', coalesce((select jsonb_agg(jsonb_build_object('kind', si.kind, 'verse_day', si.verse_day,
      'message_id', si.message_id, 'service_id', si.service_id, 'saved_at', si.created_at) order by si.created_at)
      from public.saved_items si, me where si.person_id = me.id), '[]'::jsonb),
    'notification_preferences', coalesce((select jsonb_agg(jsonb_build_object('announcements', np.announcements,
      'groups', np.groups, 'live', np.live, 'alerts', np.alerts, 'quiet_hours', np.quiet_hours,
      'quiet_start', np.quiet_start, 'quiet_end', np.quiet_end, 'live_during_quiet', np.live_during_quiet))
      from public.notification_preferences np, me where np.person_id = me.id), '[]'::jsonb),
    'devices', (select count(*) from public.push_subscriptions ps, me where ps.person_id = me.id),
    'not_included', 'pastoral_notes, pastoral_visits'
  )
  from me;
$$;

revoke all on function private.erase_person(uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_my_birthday_visibility(uuid, text), public.delete_my_account(uuid, text),
  public.my_account_deletion_blockers(uuid), public.my_data_export(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.set_my_birthday_visibility(uuid, text), public.delete_my_account(uuid, text),
  public.my_account_deletion_blockers(uuid), public.my_data_export(uuid) to authenticated;
