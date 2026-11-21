-- V04-06 · Le parent ne choisit que ses enfants actifs dans l'église scannée.
-- Une erreur sur un enfant annule toute la transaction, parent compris.
create function public.scanned_children(p_community uuid, p_slug text, p_service uuid, p_user uuid)
returns table(person_id uuid, first_name text, last_name text, already_recorded boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.first_name, p.last_name,
    exists(select 1 from public.attendances a where a.service_id=p_service and a.person_id=p.id)
  from public.scanned_service(p_community,p_slug,p_service,p_user) scan
  join kairo.churches c on c.community_id=p_community and c.slug=p_slug
  join public.persons parent on parent.community_id=p_community and parent.user_id=p_user
  join public.households h on h.church_id=c.id and h.responsible_person_id=parent.id and h.archived_at is null
  join public.household_members hm on hm.household_id=h.id and hm.relation='child' and hm.archived_at is null
  join public.persons p on p.id=hm.person_id
  where exists(select 1 from public.memberships m where m.person_id=p.id and m.church_id=c.id and m.archived_at is null)
  order by p.first_name,p.last_name,p.id;
$$;

create function public.confirm_scanned_family(
  p_community uuid, p_slug text, p_service uuid, p_user uuid,
  p_scanned_at timestamptz, p_children uuid[] default '{}'
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_parent uuid;
  v_child uuid;
  v_attendance uuid;
begin
  if p_children is null or cardinality(p_children)>30 then
    raise exception 'Sélection invalide' using errcode='23514';
  end if;
  -- Vérifier chaque identifiant avant le premier écrit. Les UUID seuls ne prouvent pas la parenté.
  foreach v_child in array p_children loop
    if v_child is null or not exists(
      select 1 from public.scanned_children(p_community,p_slug,p_service,p_user) ch
      where ch.person_id=v_child
    ) then
      raise exception 'Enfant hors du foyer autorisé' using errcode='42501';
    end if;
  end loop;
  v_attendance := public.confirm_scanned_attendance(p_community,p_slug,p_service,p_user,p_scanned_at);
  if v_attendance is null then return null; end if;
  select id into v_parent from public.persons where community_id=p_community and user_id=p_user;
  foreach v_child in array p_children loop
    perform public.record_proven_attendance(p_service,v_child,v_parent,p_scanned_at);
  end loop;
  return v_attendance;
end;
$$;

revoke all on function public.scanned_children(uuid,text,uuid,uuid),
  public.confirm_scanned_family(uuid,text,uuid,uuid,timestamptz,uuid[])
from public,anon,authenticated,service_role;
grant execute on function public.scanned_children(uuid,text,uuid,uuid),
  public.confirm_scanned_family(uuid,text,uuid,uuid,timestamptz,uuid[]) to service_role;
