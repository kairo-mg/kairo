-- V04-01 · Les séries conservent une heure civile ; les occurrences ont des instants UTC.
-- Une série distincte évite qu'une correction d'un seul culte déplace tous les suivants.
create table public.service_types (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  archived_at timestamptz,
  unique (community_id, church_id, id),
  foreign key (community_id, church_id) references kairo.churches(community_id, id)
);
create unique index service_types_name on public.service_types(church_id, lower(name)) where archived_at is null;
create table public.service_schedules (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  service_type_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  local_start timestamp not null,
  duration_minutes integer not null check (duration_minutes between 1 and 1440),
  audience text not null check (audience in ('church','tribe','department')),
  audience_id uuid,
  recurrence_rule text check (recurrence_rule ~ '^FREQ=WEEKLY;BYDAY=(SU|MO|TU|WE|TH|FR|SA)$' or recurrence_rule ~ '^FREQ=MONTHLY;BYMONTHDAY=([1-9]|[12][0-9]|3[01])$'),
  location text not null check (length(location) <= 200),
  archived_at timestamptz,
  unique (community_id, church_id, id),
  foreign key (community_id, church_id, service_type_id) references public.service_types(community_id, church_id, id),
  check ((audience = 'church') = (audience_id is null))
);
create table public.services (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  schedule_id uuid not null,
  service_type_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 160),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  -- La date générée ne change pas lors d'une correction : le job ne recrée pas le culte déplacé ou archivé.
  occurrence_at timestamptz not null,
  audience text not null check (audience in ('church','tribe','department')),
  audience_id uuid,
  recurrence_rule text,
  location text not null check (length(location) <= 200),
  archived_at timestamptz,
  unique (community_id, church_id, id),
  unique (schedule_id, occurrence_at),
  foreign key (community_id, church_id, schedule_id) references public.service_schedules(community_id, church_id, id),
  foreign key (community_id, church_id, service_type_id) references public.service_types(community_id, church_id, id),
  check ((audience = 'church') = (audience_id is null))
);
create index services_type on public.services(service_type_id);
create index service_schedules_type on public.service_schedules(service_type_id);
create index services_church_start on public.services(church_id, starts_at);
create index service_schedules_church on public.service_schedules(church_id);

create function public.can_manage_services(p_church uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.has_module(p_church, 'presences') or public.has_module(p_church, 'agenda'))
    and public.has_role(p_church, array['pastor','super_admin']::public.app_role[]);
$$;
create function public.can_read_service(p_church uuid, p_audience text, p_group uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.has_module(p_church, 'presences') or public.has_module(p_church, 'agenda')) and (
    public.has_role(p_church, array['pastor','super_admin','welcome']::public.app_role[])
    or (public.is_church_member(p_church) and (p_audience = 'church' or exists (
      select 1 from public.group_members gm join public.memberships m on m.id = gm.membership_id
      where gm.church_id = p_church and gm.group_id = p_group and gm.group_type = p_audience
        and gm.status = 'active' and m.archived_at is null
        and m.person_id = public.current_person_id(m.community_id)
    )))
  );
$$;
-- Les UUID des groupes sont polymorphes : le déclencheur vérifie aussi l'église et l'archivage.
create function public.validate_service_audience() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.audience = 'tribe' and not exists (select 1 from public.tribes where id = new.audience_id and church_id = new.church_id and community_id = new.community_id and archived_at is null)
    or new.audience = 'department' and not exists (select 1 from public.departments where id = new.audience_id and church_id = new.church_id and community_id = new.community_id and archived_at is null) then
    raise exception 'Public hors de cette église ou archivé' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger validate_audience before insert or update on public.services for each row execute function public.validate_service_audience();
create trigger validate_audience before insert or update on public.service_schedules for each row execute function public.validate_service_audience();

alter table public.service_types enable row level security;
alter table public.service_schedules enable row level security;
alter table public.services enable row level security;
create policy service_types_read on public.service_types for select to authenticated using (public.can_read_service(church_id, 'church', null));
create policy service_schedules_read on public.service_schedules for select to authenticated using (public.can_manage_services(church_id));
create policy services_read on public.services for select to authenticated using (public.can_read_service(church_id, audience, audience_id) and (archived_at is null or public.can_manage_services(church_id)));
grant select on public.service_types, public.service_schedules, public.services to authenticated;
revoke all on public.service_types, public.service_schedules, public.services from anon;
revoke insert, update, delete, truncate, references, trigger on public.service_types, public.service_schedules, public.services from authenticated;
create trigger audit after insert or update or delete on public.service_types for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.service_schedules for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.services for each row execute function public.audit_trigger();

-- Réservé au propriétaire de la base et au job. Aucun paramètre d'identité fourni par le navigateur.
create function public.generate_service_occurrences(p_schedule uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  s record;
  d date;
  v_start timestamptz;
  v_local timestamp;
  v_count integer := 0;
  v_inserted integer;
  v_first date;
begin
  for s in select ss.*, c.timezone from public.service_schedules ss join kairo.churches c on c.id = ss.church_id
    join public.service_types st on st.id = ss.service_type_id
    where ss.archived_at is null and c.archived_at is null and st.archived_at is null
      and (p_schedule is null or ss.id = p_schedule) loop
    v_first := greatest(s.local_start::date, (now() at time zone s.timezone)::date);
    for d in select v_first + n from generate_series(0,55) n loop
      if s.recurrence_rule is null and d <> s.local_start::date then continue; end if;
      if s.recurrence_rule like 'FREQ=WEEKLY;%'
        and extract(dow from d) <> extract(dow from s.local_start) then continue; end if;
      if s.recurrence_rule like 'FREQ=MONTHLY;%'
        and extract(day from d) <> extract(day from s.local_start) then continue; end if;
      v_local := d + s.local_start::time;
      v_start := v_local at time zone s.timezone;
      -- Une heure inexistante au passage à l'heure d'été n'est jamais déplacée silencieusement.
      if v_start at time zone s.timezone <> v_local then continue; end if;
      insert into public.services (community_id,church_id,schedule_id,service_type_id,title,starts_at,ends_at,occurrence_at,audience,audience_id,recurrence_rule,location)
        values (s.community_id,s.church_id,s.id,s.service_type_id,s.title,v_start,v_start + make_interval(mins => s.duration_minutes),v_start,s.audience,s.audience_id,s.recurrence_rule,s.location)
        on conflict (schedule_id, occurrence_at) do nothing;
      get diagnostics v_inserted = row_count;
      v_count := v_count + v_inserted;
    end loop;
  end loop;
  return v_count;
end;
$$;
create function public.save_service_type(p_church uuid, p_name text, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.can_manage_services(p_church) then raise exception 'Accès refusé' using errcode='insufficient_privilege'; end if;
  if p_id is null then
    insert into public.service_types(community_id,church_id,name) select community_id,id,btrim(p_name) from kairo.churches where id=p_church and archived_at is null returning id into v_id;
  else
    update public.service_types set name=btrim(p_name) where id=p_id and church_id=p_church and archived_at is null returning id into v_id;
  end if;
  if v_id is null then raise exception 'Type introuvable' using errcode='no_data_found'; end if;
  return v_id;
end;
$$;
create function public.save_service(p_church uuid,p_type uuid,p_title text,p_local_start timestamp,p_duration integer,p_audience text,p_audience_id uuid,p_location text,p_recurrence text,p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_community uuid; v_timezone text; v_start timestamptz; v_rule text;
begin
  if not public.can_manage_services(p_church) then raise exception 'Accès refusé' using errcode='insufficient_privilege'; end if;
  select community_id,timezone into v_community,v_timezone from kairo.churches where id=p_church and archived_at is null;
  if not exists(select 1 from public.service_types where id=p_type and church_id=p_church and archived_at is null) then raise exception 'Type introuvable' using errcode='check_violation'; end if;
  if p_recurrence not in ('none','weekly','monthly') or p_recurrence is null or p_duration is null or p_duration not between 1 and 1440 then raise exception 'Répétition ou durée invalide' using errcode='check_violation'; end if;
  v_start := p_local_start at time zone v_timezone;
  if v_start at time zone v_timezone <> p_local_start then raise exception 'Heure locale inexistante' using errcode='check_violation'; end if;
  v_rule := case p_recurrence when 'weekly' then 'FREQ=WEEKLY;BYDAY=' || (array['SU','MO','TU','WE','TH','FR','SA'])[extract(dow from p_local_start)::integer+1]
    when 'monthly' then 'FREQ=MONTHLY;BYMONTHDAY=' || extract(day from p_local_start)::integer else null end;
  if p_id is null then
    if p_local_start::date < (now() at time zone v_timezone)::date then raise exception 'Choisir une date à venir' using errcode='check_violation'; end if;
    insert into public.service_schedules(community_id,church_id,service_type_id,title,local_start,duration_minutes,audience,audience_id,recurrence_rule,location)
      values(v_community,p_church,p_type,btrim(p_title),p_local_start,p_duration,p_audience,p_audience_id,v_rule,btrim(p_location)) returning id into v_id;
    perform public.generate_service_occurrences(v_id);
  else
    -- Une modification porte uniquement sur cette occurrence. La série garde son heure et son public d'origine.
    update public.services set service_type_id=p_type,title=btrim(p_title),starts_at=v_start,ends_at=v_start+make_interval(mins=>p_duration),audience=p_audience,audience_id=p_audience_id,location=btrim(p_location)
      where id=p_id and church_id=p_church and archived_at is null returning id into v_id;
    if v_id is null then raise exception 'Culte introuvable' using errcode='no_data_found'; end if;
  end if;
  return v_id;
end;
$$;
create function public.archive_service(p_id uuid,p_series boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id=p_id;
  if not found or not public.can_manage_services(s.church_id) then raise exception 'Accès refusé' using errcode='insufficient_privilege'; end if;
  if p_series or s.recurrence_rule is null then
    update public.service_schedules set archived_at=now() where id=s.schedule_id;
    update public.services set archived_at=now() where schedule_id=s.schedule_id and starts_at>=now() and archived_at is null;
  end if;
  update public.services set archived_at=now() where id=p_id and archived_at is null;
end;
$$;
create function public.archive_service_type(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_church uuid;
begin
  select church_id into v_church from public.service_types where id=p_id;
  if not public.can_manage_services(v_church) then raise exception 'Accès refusé' using errcode='insufficient_privilege'; end if;
  if exists(select 1 from public.service_schedules where service_type_id=p_id and archived_at is null) then raise exception 'Type encore utilisé' using errcode='foreign_key_violation'; end if;
  update public.service_types set archived_at=now() where id=p_id;
end;
$$;
revoke all on function public.can_manage_services(uuid),public.can_read_service(uuid,text,uuid),public.validate_service_audience(),public.generate_service_occurrences(uuid),public.save_service_type(uuid,text,uuid),public.save_service(uuid,uuid,text,timestamp,integer,text,uuid,text,text,uuid),public.archive_service(uuid,boolean),public.archive_service_type(uuid) from public,anon,authenticated,service_role;
grant execute on function public.can_manage_services(uuid),public.can_read_service(uuid,text,uuid),public.save_service_type(uuid,text,uuid),public.save_service(uuid,uuid,text,timestamp,integer,text,uuid,text,text,uuid),public.archive_service(uuid,boolean),public.archive_service_type(uuid) to authenticated;
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('service-occurrences','15 3 * * *', 'select public.generate_service_occurrences()');
