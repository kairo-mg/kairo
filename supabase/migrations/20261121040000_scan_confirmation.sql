-- V04-04 · Ces RPC ne sont jamais accordées au navigateur. Leur appelant serveur
-- vérifie d'abord le cookie HMAC et la session Auth : ni une heure de scan ni un
-- identifiant de compte envoyés dans un formulaire ne constituent une preuve.
create function public.scanned_service(
  p_community uuid,
  p_slug text,
  p_service uuid,
  p_user uuid
)
returns table (
  church_name text,
  service_title text,
  starts_at timestamptz,
  timezone text,
  is_visitor boolean,
  already_recorded boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.name,
    s.title,
    s.starts_at,
    c.timezone,
    not exists (
      select 1 from public.memberships m
      where m.person_id = p.id and m.church_id = c.id
        and m.archived_at is null and m.is_home_church and m.status <> 'visitor'
    ),
    exists (
      select 1 from public.attendances a
      where a.service_id = s.id and a.person_id = p.id
    )
  from public.services s
  join kairo.churches c on c.id = s.church_id and c.community_id = s.community_id
  join public.persons p on p.community_id = c.community_id and p.user_id = p_user
  where c.community_id = p_community and c.slug = p_slug and c.archived_at is null
    and s.id = p_service and s.archived_at is null
    and public.has_module(c.id, 'presences')
    and now() between s.starts_at - interval '1 hour' and s.starts_at + interval '3 hours';
$$;

create function public.confirm_scanned_attendance(
  p_community uuid,
  p_slug text,
  p_service uuid,
  p_user uuid,
  p_scanned_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_person uuid;
begin
  if not exists (
    select 1 from public.scanned_service(p_community, p_slug, p_service, p_user)
  ) then
    return null;
  end if;

  -- L'identité vient de la session vérifiée sur le serveur. La fonction interne
  -- contrôle l'âge de la preuve ; son insertion conserve l'audit et l'unicité.
  select id into v_person from public.persons
  where community_id = p_community and user_id = p_user;

  return public.record_proven_attendance(p_service, v_person, v_person, p_scanned_at);
end;
$$;

revoke all on function
  public.scanned_service(uuid, text, uuid, uuid),
  public.confirm_scanned_attendance(uuid, text, uuid, uuid, timestamptz)
from public, anon, authenticated, service_role;

grant execute on function
  public.scanned_service(uuid, text, uuid, uuid),
  public.confirm_scanned_attendance(uuid, text, uuid, uuid, timestamptz)
to service_role;
