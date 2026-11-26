-- Lot P6 · P6-01 · Le contexte de l'administration en UN appel (hors plan, performance).
-- Avant : verifierAccesAdmin et le gabarit enchaînaient admin_church_ids, my_session_is_active, admin_churches, la
-- fiche (persons), puis is_principal_pastor, memberships et member_roles, puis church_modules et has_sensitive_access :
-- trois à quatre allers-retours à la suite sur CHAQUE page de l'administration (pointes de 450 à 860 ms en
-- préproduction, 26 novembre 2026). Ici, un seul objet jsonb.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Elle compose les fonctions existantes, qui gardent
-- chacune leurs vérifications (admin_churches, my_session_is_active, current_person_id, is_principal_pastor,
-- church_modules, has_sensitive_access), et ses lectures directes (persons, memberships, member_roles) passent par la
-- RLS de la personne connectée, comme les lectures de lib/auth.ts avant elle.
--
-- p_active_church : le choix du cookie du sélecteur (V02-13). Il n'est JAMAIS cru sur parole : retenu seulement s'il
-- désigne une église administrée, sinon la première par nom (même règle que chooseActiveChurch, packages/core).
--
-- Réponse :
--   session_active : false si cet appareil a été déconnecté à distance (V02-16). Alors seules les églises sont
--                    rendues (pour garder l'ordre des refus de verifierAccesAdmin), rien d'autre : ni fiche, ni rôles ;
--   churches       : les églises administrées (admin_churches), triées par nom ;
--   active_church_id, person, roles, is_principal_pastor, modules (activés), sensitive_notes : pour l'église active.
create function public.admin_context(p_community uuid, p_active_church uuid default null)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_churches jsonb;
  v_active uuid;
  v_person uuid;
  v_person_json jsonb;
  v_roles jsonb := '[]'::jsonb;
  v_modules jsonb := '[]'::jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'timezone', c.timezone,
           'is_super_admin', coalesce(c.is_super_admin, false)) order by c.name, c.id), '[]'::jsonb)
    into v_churches
  from public.admin_churches(p_community) c;

  if not public.my_session_is_active() then
    return jsonb_build_object('session_active', false, 'churches', v_churches, 'active_church_id', null,
      'person', null, 'roles', '[]'::jsonb, 'is_principal_pastor', false, 'modules', '[]'::jsonb,
      'sensitive_notes', false);
  end if;

  -- L'église active : le choix s'il est administré, sinon la première (par nom, comme admin_churches)
  select (e ->> 'id')::uuid into v_active
  from jsonb_array_elements(v_churches) with ordinality as x(e, n)
  order by ((e ->> 'id')::uuid = p_active_church) desc nulls last, n
  limit 1;

  v_person := public.current_person_id(p_community);
  if v_person is not null then
    select jsonb_build_object('id', p.id, 'first_name', p.first_name, 'last_name', p.last_name)
      into v_person_json
    from public.persons p where p.id = v_person;
  end if;

  if v_active is not null then
    if v_person is not null then
      -- Ses rôles actifs dans l'église active (politiques « self » de memberships et member_roles)
      select coalesce(jsonb_agg(distinct r.role order by r.role), '[]'::jsonb) into v_roles
      from public.memberships m
      join public.member_roles r on r.membership_id = m.id and r.archived_at is null
      where m.church_id = v_active and m.person_id = v_person and m.archived_at is null;
    end if;
    select coalesce(jsonb_agg(cm.module_key order by cm.module_key), '[]'::jsonb) into v_modules
    from public.church_modules(v_active) cm where cm.enabled;
  end if;

  return jsonb_build_object(
    'session_active', true,
    'churches', v_churches,
    'active_church_id', v_active,
    'person', v_person_json,
    'roles', v_roles,
    'is_principal_pastor', v_active is not null and coalesce(public.is_principal_pastor(v_active), false),
    'modules', v_modules,
    'sensitive_notes', v_active is not null
      and coalesce(public.has_sensitive_access(v_active, 'pastoral_notes'), false)
  );
end;
$$;

revoke all on function public.admin_context(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_context(uuid, uuid) to authenticated;
