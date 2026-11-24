-- V05-02 · Première source de notifications ; le centre général arrive au lot 20.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  person_id uuid not null,
  kind text not null check(kind='absence_alert'),
  absence_alert_id uuid not null unique,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key(community_id,church_id,absence_alert_id) references public.absence_alerts(community_id,church_id,id),
  foreign key(community_id,person_id) references public.persons(community_id,id)
);
create index notifications_person on public.notifications(person_id);
create index notifications_church on public.notifications(community_id,church_id);
alter table public.notifications enable row level security;
revoke all on public.notifications from public,anon,authenticated,service_role;
grant select on public.notifications to authenticated;
create policy notifications_select_self on public.notifications for select to authenticated using (
  person_id=public.current_person_id(community_id) and exists (
    select 1 from public.absence_alerts a where a.id=absence_alert_id and public.can_follow_absence(a.membership_id)
  )
);
create trigger audit after insert or update or delete on public.notifications
  for each row execute function public.audit_trigger('masque');
create function public.notify_absence_alert() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  insert into public.notifications(community_id,church_id,person_id,kind,absence_alert_id)
    values(new.community_id,new.church_id,new.for_person_id,'absence_alert',new.id);
  return new;
end;
$$;
create trigger notify_absence_alert after insert on public.absence_alerts
  for each row execute function public.notify_absence_alert();
create function public.my_absence_notifications(p_church uuid)
returns table(id uuid,membership_id uuid,first_name text,last_name text,weeks_absent integer,created_for_date date,read_at timestamptz,status text)
language sql stable security definer set search_path='' as $$
  select n.id,m.id,p.first_name,p.last_name,a.weeks_absent,a.created_for_date,n.read_at,a.status
  from public.notifications n join public.absence_alerts a on a.id=n.absence_alert_id
  join public.memberships m on m.id=a.membership_id join public.persons p on p.id=m.person_id
  where n.church_id=p_church and n.person_id=public.current_person_id(n.community_id)
    and public.can_follow_absence(m.id)
  order by n.created_at desc,n.id limit 100;
$$;
create function public.mark_absence_notification_read(p_notification uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare n public.notifications;
begin
  select notification.* into n from public.notifications notification
    join public.absence_alerts a on a.id=notification.absence_alert_id
  where notification.id=p_notification
    and notification.person_id=public.current_person_id(notification.community_id)
    and public.can_follow_absence(a.membership_id) for update of notification;
  if not found then raise exception 'Accès refusé' using errcode='42501'; end if;
  update public.notifications set read_at=coalesce(read_at,now()) where notifications.id=n.id;
  return true;
end;
$$;
revoke all on function public.notify_absence_alert(),public.my_absence_notifications(uuid),public.mark_absence_notification_read(uuid) from public,anon,authenticated,service_role;
grant execute on function public.my_absence_notifications(uuid),public.mark_absence_notification_read(uuid) to authenticated;
