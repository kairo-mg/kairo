-- Lot G1 · La cloche de l'administration (hors plan, décidé par Melki le 30 novembre 2026). Un panneau « Activité » qui
-- rassemble, pour la personne connectée et l'église ACTIVE, ce qui l'attend :
--   - absence       : ses alertes d'absence (V05-02 ; « lu » déjà gardé dans notifications.read_at) ;
--   - department    : les demandes d'adhésion à un département qu'elle peut décider (son responsable, le pasteur,
--                     le super admin, comme decide_department_request) ;
--   - invitation    : les inscriptions par lien personnel à valider (l'accueil, le pasteur, le super admin, comme
--                     review_member_invitation) ;
--   - role          : les propositions de rôle à décider (le pasteur principal, comme decide_role_proposal).
-- Chaque source garde SES règles : la fonction ne montre que ce que la personne pourrait décider sur l'écran concerné.
-- Aucun contenu sensible : le nom de la personne et le groupe ou le rôle seulement (jamais une note, un motif, un
-- courriel). Seules les 50 plus récentes sont rendues ; le compte des non lues porte sur tout.
--
-- « Lu » pour les trois dernières sources : admin_notification_reads (une ligne par personne et par élément). Elle porte
-- community_id et church_id (règle 1), la RLS, et aucun droit direct : on la lit et l'écrit par les fonctions.

create table public.admin_notification_reads (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  person_id uuid not null,
  kind text not null check (kind in ('department', 'invitation', 'role')),
  item_id uuid not null,
  read_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict,
  unique (person_id, kind, item_id)
);
create index admin_notification_reads_community_idx on public.admin_notification_reads (community_id);
create index admin_notification_reads_church_idx on public.admin_notification_reads (church_id);
alter table public.admin_notification_reads enable row level security;
revoke all on public.admin_notification_reads from public, anon, authenticated, service_role;
create trigger audit after insert or update or delete on public.admin_notification_reads
  for each row execute function public.audit_trigger();

-- Les éléments de la personne connectée dans cette église (vue interne des fonctions ci-dessous)
create function private.admin_notification_items(p_church uuid)
returns table (kind text, id uuid, created_at timestamptz, read boolean, person_name text, detail text,
  membership_id uuid)
language sql stable security definer set search_path = '' as $$
  with moi as (
    select c.community_id, public.current_person_id(c.community_id) as person_id
    from kairo.churches c where c.id = p_church
  )
  -- Alertes d'absence (mêmes conditions que my_absence_notifications)
  select 'absence'::text, n.id, n.created_at, n.read_at is not null, p.first_name || ' ' || p.last_name,
         a.weeks_absent::text, m.id
  from public.notifications n
  join moi on n.person_id = moi.person_id
  join public.absence_alerts a on a.id = n.absence_alert_id
  join public.memberships m on m.id = a.membership_id
  join public.persons p on p.id = m.person_id
  where n.church_id = p_church and n.kind = 'absence_alert' and public.can_follow_absence(m.id)
    and n.created_at > now() - interval '60 days'
  union all
  -- Demandes d'adhésion à un département, en attente
  select 'department', g.id, g.requested_at,
         exists (select 1 from public.admin_notification_reads r join moi on r.person_id = moi.person_id
                 where r.kind = 'department' and r.item_id = g.id),
         p.first_name || ' ' || p.last_name, d.name, m.id
  from public.group_members g
  join public.departments d on d.id = g.group_id
  join public.memberships m on m.id = g.membership_id
  join public.persons p on p.id = m.person_id
  where g.church_id = p_church and g.group_type = 'department' and g.status = 'pending'
    and (public.has_role(p_church, array['dept_leader']::public.app_role[], g.group_id)
         or public.has_role(p_church, array['super_admin', 'pastor']::public.app_role[]))
  union all
  -- Inscriptions par lien personnel à valider
  select 'invitation', i.id, i.used_at,
         exists (select 1 from public.admin_notification_reads r join moi on r.person_id = moi.person_id
                 where r.kind = 'invitation' and r.item_id = i.id),
         p.first_name || ' ' || p.last_name, null, m.id
  from public.member_invitations i
  join public.memberships m on m.id = i.membership_id
  join public.persons p on p.id = m.person_id
  where i.church_id = p_church and i.requires_approval and i.used_at is not null and i.approved_at is null
    and i.revoked_at is null
    and public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[])
  union all
  -- Propositions de rôle à décider (le pasteur principal)
  select 'role', rp.id, rp.created_at,
         exists (select 1 from public.admin_notification_reads r join moi on r.person_id = moi.person_id
                 where r.kind = 'role' and r.item_id = rp.id),
         p.first_name || ' ' || p.last_name, rp.role::text, m.id
  from public.role_proposals rp
  join public.memberships m on m.id = rp.membership_id
  join public.persons p on p.id = m.person_id
  where rp.church_id = p_church and rp.status = 'pending' and public.is_principal_pastor(p_church);
$$;

-- Le panneau : les 50 plus récentes, et le nombre de non lues
create function public.admin_notifications(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.my_session_is_active() or not public.has_aal2() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'unread', (select count(*) from private.admin_notification_items(p_church) i where not i.read),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'kind', i.kind, 'id', i.id, 'created_at', i.created_at, 'read', i.read, 'person_name', i.person_name,
        'detail', i.detail, 'membership_id', i.membership_id
      ) order by i.created_at desc, i.id)
      from (select * from private.admin_notification_items(p_church) order by created_at desc, id limit 50) i
    ), '[]'::jsonb)
  );
end;
$$;

-- Marquer un élément comme lu (seulement s'il est dans SA liste)
create function public.mark_admin_notification_read(p_church uuid, p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_community uuid; v_person uuid;
begin
  if not public.my_session_is_active() or not public.has_aal2() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if not exists (select 1 from private.admin_notification_items(p_church) i where i.kind = p_kind and i.id = p_id) then
    raise exception 'Notification introuvable' using errcode = '42501';
  end if;
  select community_id into v_community from kairo.churches where id = p_church;
  v_person := public.current_person_id(v_community);
  if p_kind = 'absence' then
    update public.notifications set read_at = coalesce(read_at, now()) where id = p_id and person_id = v_person;
  else
    insert into public.admin_notification_reads (community_id, church_id, person_id, kind, item_id)
      values (v_community, p_church, v_person, p_kind, p_id)
      on conflict (person_id, kind, item_id) do nothing;
  end if;
end;
$$;

-- « Tout marquer comme lu »
create function public.mark_all_admin_notifications_read(p_church uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_community uuid; v_person uuid; v_count integer;
begin
  if not public.my_session_is_active() or not public.has_aal2() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select community_id into v_community from kairo.churches where id = p_church;
  v_person := public.current_person_id(v_community);
  if v_community is null or v_person is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select count(*) into v_count from private.admin_notification_items(p_church) i where not i.read;
  update public.notifications set read_at = now()
    where person_id = v_person and read_at is null
      and id in (select i.id from private.admin_notification_items(p_church) i where i.kind = 'absence');
  insert into public.admin_notification_reads (community_id, church_id, person_id, kind, item_id)
    select v_community, p_church, v_person, i.kind, i.id from private.admin_notification_items(p_church) i
    where i.kind <> 'absence' and not i.read
    on conflict (person_id, kind, item_id) do nothing;
  return v_count;
end;
$$;

revoke all on function private.admin_notification_items(uuid) from public, anon, authenticated, service_role;
revoke all on function public.admin_notifications(uuid), public.mark_admin_notification_read(uuid, text, uuid),
  public.mark_all_admin_notifications_read(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_notifications(uuid), public.mark_admin_notification_read(uuid, text, uuid),
  public.mark_all_admin_notifications_read(uuid) to authenticated;
