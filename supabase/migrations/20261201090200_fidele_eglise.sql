-- Lot P2 (suite) · L'écran « Mon église » de l'espace fidèle en UN appel (hors plan, performance).
-- Avant : la fiche (persons), PUIS l'appartenance (my_home_church), les départements et les adhésions : deux
-- allers-retours à la suite, répétés à chaque préchargement de l'onglet « Église » (lot P3). La page lance maintenant
-- cette fonction EN MÊME TEMPS que la lecture de la fiche.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Elle compose my_home_church, et ses lectures directes
-- (departments, group_members) passent par la RLS de la personne connectée, comme les lectures de la page avant elle.
--
-- Même règle que la page (lot M) : les départements non archivés de SON église d'origine seulement (un pasteur ou un
-- super admin en lit d'autres par son rôle), et le statut de SES adhésions (en attente ou actives) à ces départements,
-- par SON appartenance à cette église (sinon un pasteur verrait « Membre » partout).
--
-- null : aucune fiche de la personne connectée dans cette communauté, ou session inactive.
-- « church_id » null et liste vide : une fiche sans appartenance active.
create function public.fidele_eglise(p_community uuid)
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
  v_departments jsonb := '[]'::jsonb;
begin
  if v_person is null or not public.my_session_is_active() then
    return null;
  end if;
  select c.church_id, c.membership_id into v_church, v_membership from public.my_home_church(p_community) c;
  if v_church is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', d.id, 'name', d.name,
             'status', (select g.status from public.group_members g
                        where g.membership_id = v_membership and g.group_type = 'department'
                          and g.group_id = d.id and g.status in ('pending', 'active')
                        order by g.status = 'active' desc limit 1))
           order by d.name, d.id), '[]'::jsonb)
      into v_departments
    from public.departments d
    where d.church_id = v_church and d.archived_at is null;
  end if;

  return jsonb_build_object('church_id', v_church, 'departments', v_departments);
end;
$$;

revoke all on function public.fidele_eglise(uuid) from public, anon, authenticated, service_role;
grant execute on function public.fidele_eglise(uuid) to authenticated;
