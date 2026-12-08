-- Lot P2 (suite) · P2-05 · L'agenda de l'espace fidèle en UN appel (hors plan, performance).
-- Avant : le module (has_module) et le fuseau (my_member_card), PUIS l'appartenance (memberships), PUIS quatre lectures
-- (group_members, services, tribes, departments) : trois allers-retours à la suite, sept appels, répétés à chaque
-- préchargement de l'onglet « Agenda » (lot P3). Ici, un seul objet jsonb.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Elle compose my_home_church et has_module, qui gardent
-- leurs vérifications, et ses lectures directes (services, group_members, tribes, departments) passent par la RLS de la
-- personne connectée, comme les lectures de la page avant elle.
--
-- Même règle que programmesDuFidele (apps/web/lib/agenda.ts, lot 23) : les programmes de SON église d'origine, non
-- archivés, qui finissent après p_from et commencent avant p_to, pour toute l'église ou pour un groupe (tribu,
-- département) dont la personne est membre active ; le nom du groupe ; 300 au plus, dans l'ordre chronologique.
--
-- null : aucune fiche de la personne connectée dans cette communauté, ou session inactive.
-- « church » null : une fiche sans appartenance active (la page répond 404 avant d'appeler la fonction).
create function public.fidele_agenda(p_community uuid, p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id(p_community);
  v_church uuid;
  v_membership uuid;
  v_timezone text;
  v_agenda boolean := false;
  v_services jsonb := '[]'::jsonb;
begin
  if v_person is null or not public.my_session_is_active() then
    return null;
  end if;
  select c.church_id, c.membership_id, c.timezone into v_church, v_membership, v_timezone
  from public.my_home_church(p_community) c;
  if v_church is null then
    return jsonb_build_object('church', null, 'agenda', false, 'services', '[]'::jsonb);
  end if;

  v_agenda := coalesce(public.has_module(v_church, 'agenda'), false);
  if v_agenda then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'title', s.title, 'starts_at', s.starts_at, 'ends_at', s.ends_at, 'location', s.location,
             'audience', s.audience, 'audience_id', s.audience_id,
             'group_name', coalesce((select t.name from public.tribes t where t.id = s.audience_id),
                                    (select d.name from public.departments d where d.id = s.audience_id)))
           order by s.starts_at, s.id), '[]'::jsonb)
      into v_services
    from (
      select x.id, x.title, x.starts_at, x.ends_at, x.location, x.audience, x.audience_id
      from public.services x
      where x.church_id = v_church and x.archived_at is null
        and x.ends_at >= p_from and x.starts_at < p_to
        and (x.audience = 'church' or (x.audience_id is not null and x.audience_id in (
              select g.group_id from public.group_members g
              where g.membership_id = v_membership and g.status = 'active')))
      order by x.starts_at, x.id
      limit 300
    ) s;
  end if;

  return jsonb_build_object(
    'church', jsonb_build_object('id', v_church, 'timezone', v_timezone),
    'agenda', v_agenda,
    'services', v_services
  );
end;
$$;

revoke all on function public.fidele_agenda(uuid, timestamptz, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.fidele_agenda(uuid, timestamptz, timestamptz) to authenticated;
