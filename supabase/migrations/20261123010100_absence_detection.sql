-- Le formulaire existant autorise 1 à 12 dimanches ; imposer aussi cette borne dans la base.
alter table public.church_settings add constraint absence_threshold_upper_bound check(absence_threshold<=12);

-- V05-01 · Fondation des pauses ; leur parcours de série arrive au lot 25.
create table public.streak_pauses (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  person_id uuid not null,
  starts_on date not null check(isfinite(starts_on)),
  ends_on date not null check(isfinite(ends_on)),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check(ends_on>=starts_on),
  foreign key(community_id,church_id) references kairo.churches(community_id,id),
  foreign key(community_id,person_id) references public.persons(community_id,id)
);
create index streak_pauses_person on public.streak_pauses(person_id);
create index streak_pauses_church on public.streak_pauses(community_id,church_id);
alter table public.streak_pauses enable row level security;
revoke all on public.streak_pauses from public,anon,authenticated,service_role;
-- Aucun accès applicatif avant le parcours dédié ; le calcul interne peut déjà les exclure.
create trigger audit after insert or update or delete on public.streak_pauses
  for each row execute function public.audit_trigger('masque');

create table public.absence_alerts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  membership_id uuid not null,
  for_person_id uuid not null,
  weeks_absent integer not null check(weeks_absent>0),
  status text not null default 'open' check(status in ('open','done')),
  created_for_date date not null,
  created_at timestamptz not null default now(),
  foreign key(community_id,church_id,membership_id) references public.memberships(community_id,church_id,id),
  foreign key(community_id,for_person_id) references public.persons(community_id,id),
  unique(membership_id,for_person_id,created_for_date),
  unique(community_id,church_id,id)
);
create index absence_alerts_membership on public.absence_alerts(membership_id);
create index absence_alerts_person on public.absence_alerts(for_person_id);
create index absence_alerts_church on public.absence_alerts(community_id,church_id);
alter table public.absence_alerts enable row level security;
revoke all on public.absence_alerts from public,anon,authenticated,service_role;
grant select on public.absence_alerts to authenticated;
create policy absence_alerts_select_scope on public.absence_alerts for select to authenticated
  using(public.can_follow_absence(membership_id));
create trigger audit after insert or update or delete on public.absence_alerts
  for each row execute function public.audit_trigger('masque');

create function public.absence_is_excused(p_membership uuid,p_day date) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.memberships m where m.id=p_membership and (
      exists(select 1 from public.absence_notices n where n.membership_id=m.id and n.archived_at is null and p_day between n.starts_on and n.ends_on)
      or exists(select 1 from public.streak_pauses p where p.person_id=m.person_id and p.church_id=m.church_id and p.archived_at is null and p_day between p.starts_on and p.ends_on)
    )
  );
$$;
-- Le calcul interne est séparé de la projection autorisée, pour être appelé aussi par pg_cron.
create function public.absence_candidates(p_church uuid,p_as_of timestamptz)
returns table(membership_id uuid,weeks_absent integer,created_for_date date)
language sql stable security definer set search_path='' as $$
  with settings as (
    select c.id,c.timezone,s.absence_threshold,
      (p_as_of at time zone c.timezone)::date-extract(dow from p_as_of at time zone c.timezone)::integer as sunday
    from kairo.churches c join kairo.communities co on co.id=c.community_id
    join public.church_settings s on s.church_id=c.id
    where c.id=p_church and c.archived_at is null and co.archived_at is null and co.status='active'
      and public.has_module(c.id,'pastoral_care') and public.has_module(c.id,'presences')
  )
  select m.id,s.absence_threshold,s.sunday
  from settings s join public.memberships m on m.church_id=s.id
  where m.archived_at is null and m.status in ('newcomer','assembly','member')
    -- Attendre N dimanches depuis le rattachement évite l’alerte à peine inscrit.
    and (m.joined_at at time zone s.timezone)::date<=s.sunday-7*(s.absence_threshold-1)
    and not exists (
      select 1 from generate_series(0,s.absence_threshold-1) week(n)
      where public.absence_is_excused(m.id,s.sunday-7*week.n)
        or exists (
          select 1 from public.attendances a join public.services service on service.id=a.service_id
          where a.person_id=m.person_id and a.community_id=m.community_id and a.archived_at is null
            and service.archived_at is null
            and (service.starts_at at time zone s.timezone)::date=s.sunday-7*week.n
        )
    );
$$;
create function public.absent_members(p_church uuid,p_as_of timestamptz default now())
returns table(membership_id uuid,weeks_absent integer,created_for_date date)
language sql stable security definer set search_path='' as $$
  select c.* from public.absence_candidates(p_church,p_as_of) c
  where public.can_follow_absence(c.membership_id);
$$;

-- Une tribu sans responsable actif est confiée aux pasteurs, comme une fiche sans tribu.
create function public.absence_recipients(p_membership uuid) returns table(person_id uuid)
language sql stable security definer set search_path='' as $$
  with leaders as (
    select distinct member.person_id from public.group_members g
    join public.tribes t on t.id=g.group_id and t.archived_at is null
    join public.member_roles role on role.scope_id=t.id and role.role='tribe_leader' and role.archived_at is null
    join public.memberships member on member.id=role.membership_id and member.archived_at is null
    where g.membership_id=p_membership and g.group_type='tribe' and g.status='active'
  )
  select l.person_id from leaders l
  union
  select member.person_id from public.memberships target
  join public.member_roles role on role.church_id=target.church_id and role.role='pastor' and role.archived_at is null
  join public.memberships member on member.id=role.membership_id and member.archived_at is null
  where target.id=p_membership and not exists(select 1 from leaders);
$$;
create function public.generate_absence_alerts(p_church uuid,p_as_of timestamptz default now()) returns integer
language plpgsql security definer set search_path='' as $$
declare inserted integer;
begin
  -- Le verrou et la clé unique rendent une relance ou deux déclenchements concurrents sans doublons.
  perform pg_advisory_xact_lock(hashtextextended(p_church::text,14));
  update public.absence_alerts a set status='done'
  where a.church_id=p_church and a.status='open' and not exists (
    select 1 from public.absence_candidates(p_church,p_as_of) c
    cross join lateral public.absence_recipients(c.membership_id) r
    where c.membership_id=a.membership_id and r.person_id=a.for_person_id
  );
  insert into public.absence_alerts(community_id,church_id,membership_id,for_person_id,weeks_absent,created_for_date)
    select m.community_id,m.church_id,c.membership_id,r.person_id,c.weeks_absent,c.created_for_date
    from public.absence_candidates(p_church,p_as_of) c join public.memberships m on m.id=c.membership_id
    cross join lateral public.absence_recipients(c.membership_id) r
    on conflict(membership_id,for_person_id,created_for_date) do nothing;
  get diagnostics inserted=row_count;
  return inserted;
end;
$$;
create function public.absence_job_is_due(p_as_of timestamptz,p_timezone text) returns boolean
language sql stable set search_path='' as $$
  select extract(isodow from p_as_of at time zone p_timezone)=7
    and extract(hour from p_as_of at time zone p_timezone)=20;
$$;
create function public.run_due_absence_jobs() returns void
language plpgsql security definer set search_path='' as $$
declare church record;
begin
  for church in select id from kairo.churches where archived_at is null and public.absence_job_is_due(now(),timezone)
  loop
    perform public.generate_absence_alerts(church.id,now());
  end loop;
end;
$$;
revoke all on function public.absence_is_excused(uuid,date),public.absence_candidates(uuid,timestamptz),public.absence_recipients(uuid),public.generate_absence_alerts(uuid,timestamptz),public.absence_job_is_due(timestamptz,text),public.run_due_absence_jobs(),public.absent_members(uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.absent_members(uuid,timestamptz) to authenticated;
-- Les cinq minutes offrent des reprises dans l’heure de 20 h, même après un échec à 20 h pile.
select cron.schedule('absence-alerts','*/5 * * * *','select public.run_due_absence_jobs()');
