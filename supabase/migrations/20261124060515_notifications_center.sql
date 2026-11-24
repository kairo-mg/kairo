-- V06-04 · Le centre de notifications (la cloche de l'accueil, planche) : une seule liste pour la personne, lue ou non lue.
-- La table notifications du lot 14 ne portait que les alertes d'absence ; elle accepte maintenant aussi les messages de
-- l'église (V06-05, créés à l'envoi au lot 21). Une notification désigne SA source (l'alerte ou le message) : son texte
-- se construit à l'affichage, dans la langue de la personne, jamais copié dans la notification.
--
--   my_notifications(communauté) : les 100 dernières notifications de la personne connectée, avec ce qu'il faut pour les
--     afficher (le nom de la personne à suivre ou le titre du message). Une alerte d'absence n'apparaît que si la
--     personne peut encore suivre cette absence (can_follow_absence, lot 14) ; un message, que s'il est envoyé.
--   mark_notification_read(notification) et mark_all_notifications_read(communauté) : la sienne seulement ; la première
--     date de lecture est gardée.
-- Règle 12 : jamais modifiée une fois fusionnée.

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications alter column absence_alert_id drop not null;
alter table public.notifications add column message_id uuid;
alter table public.notifications add constraint notifications_message_fkey
  foreign key (community_id, church_id, message_id) references public.messages (community_id, church_id, id)
  on delete restrict;
alter table public.notifications add constraint notifications_kind_check check (
  (kind = 'absence_alert' and absence_alert_id is not null and message_id is null)
  or (kind = 'message' and message_id is not null and absence_alert_id is null)
);
create unique index notifications_message_person_idx on public.notifications (message_id, person_id)
  where message_id is not null;
create index notifications_message_idx on public.notifications (message_id);

-- La lecture : la sienne, et seulement si sa source lui est encore lisible
drop policy notifications_select_self on public.notifications;
create policy notifications_select_self on public.notifications for select to authenticated using (
  person_id = (select public.current_person_id(community_id)) and (
    (kind = 'absence_alert' and exists (
      select 1 from public.absence_alerts a where a.id = absence_alert_id and public.can_follow_absence(a.membership_id)))
    or (kind = 'message' and exists (
      select 1 from public.messages m where m.id = message_id and m.status = 'sent' and m.archived_at is null))
  )
);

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
  message_title text
)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id, n.kind, n.created_at, n.read_at,
         m.id, p.first_name, p.last_name, a.weeks_absent,
         msg.id, msg.title
  from public.notifications n
  left join public.absence_alerts a on a.id = n.absence_alert_id
  left join public.memberships m on m.id = a.membership_id
  left join public.persons p on p.id = m.person_id
  left join public.messages msg on msg.id = n.message_id
  where n.community_id = p_community
    and n.person_id = public.current_person_id(p_community)
    and public.my_session_is_active()
    and (
      (n.kind = 'absence_alert' and public.can_follow_absence(a.membership_id))
      or (n.kind = 'message' and msg.status = 'sent' and msg.archived_at is null)
    )
  order by n.created_at desc, n.id
  limit 100;
$$;

create function public.mark_notification_read(p_notification uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n set read_at = coalesce(n.read_at, now())
  where n.id = p_notification and n.person_id = public.current_person_id(n.community_id);
  if not found then
    raise exception 'Notification introuvable' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

create function public.mark_all_notifications_read(p_community uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.notifications n set read_at = now()
  where n.community_id = p_community and n.person_id = public.current_person_id(p_community) and n.read_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.my_notifications(uuid), public.mark_notification_read(uuid),
  public.mark_all_notifications_read(uuid) from public, anon, authenticated, service_role;
grant execute on function public.my_notifications(uuid), public.mark_notification_read(uuid),
  public.mark_all_notifications_read(uuid) to authenticated;
