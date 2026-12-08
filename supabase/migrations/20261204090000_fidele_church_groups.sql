-- Lot D2b · « Mon église » fidèle à la planche v1.6 (hors plan, fidélité) : la carte « Ma tribu » (son nom, son
-- responsable, son nombre de membres) et, pour chaque département, son responsable et son nombre de membres.
--
-- Pourquoi une fonction SECURITY DEFINER : la RLS ne laisse pas un fidèle lire la fiche des autres personnes ni les
-- adhésions des autres. Cette fonction ne rend QUE ce que la planche montre, et rien d'autre :
--   - le responsable sous la forme « Prénom N. » (jamais le nom complet, ni courriel, ni téléphone) ;
--   - un NOMBRE de membres, jamais la liste ;
--   - seulement pour les tribus et départements de l'église d'origine de la personne connectée (my_home_church :
--     session active, fiche non anonymisée), et sa tribu à elle.
-- Un responsable dont l'appartenance est archivée, le rôle retiré ou la fiche anonymisée n'apparaît pas.
--
-- fidele_eglise (SECURITY INVOKER, lot P2) reste l'unique appel de l'écran : sa nouvelle version ajoute « tribe » et,
-- à chaque département, « leader » et « members ». La migration d'origine n'est pas modifiée (règle 12).

-- Le responsable d'un groupe, en « Prénom N. » : le plus ancien rôle actif sur ce groupe
create function private.group_leader_label(p_church uuid, p_role public.app_role, p_scope_type text, p_scope_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select btrim(p.first_name) || coalesce(' ' || upper(left(btrim(p.last_name), 1)) || '.', '')
  from public.member_roles r
  join public.memberships m on m.id = r.membership_id and m.church_id = r.church_id and m.archived_at is null
  join public.persons p on p.id = m.person_id and p.community_id = m.community_id and p.anonymized_at is null
  where r.church_id = p_church and r.role = p_role and r.scope_type = p_scope_type and r.scope_id = p_scope_id
    and r.archived_at is null
  order by r.granted_at, r.id
  limit 1;
$$;

-- Le nombre de membres actifs d'un groupe (appartenances non archivées)
create function private.group_member_count(p_church uuid, p_group_type text, p_group_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.group_members g
  join public.memberships m on m.id = g.membership_id and m.church_id = g.church_id and m.archived_at is null
  where g.church_id = p_church and g.group_type = p_group_type and g.group_id = p_group_id and g.status = 'active';
$$;

revoke all on function private.group_leader_label(uuid, public.app_role, text, uuid) from public, anon, authenticated, service_role;
revoke all on function private.group_member_count(uuid, text, uuid) from public, anon, authenticated, service_role;

-- Le résumé des groupes de SON église : appelé par fidele_eglise, et seulement pour la personne connectée
create function public.my_church_groups(p_community uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_church uuid;
  v_membership uuid;
  v_tribe jsonb;
  v_departments jsonb;
begin
  -- my_home_church vérifie la session (active) et la fiche (non anonymisée) de la personne connectée
  select c.church_id, c.membership_id into v_church, v_membership from public.my_home_church(p_community) c;
  if v_church is null then
    return null;
  end if;

  select jsonb_build_object(
           'id', t.id,
           'name', t.name,
           'leader', private.group_leader_label(v_church, 'tribe_leader', 'tribe', t.id),
           'members', private.group_member_count(v_church, 'tribe', t.id))
    into v_tribe
  from public.group_members g
  join public.tribes t on t.id = g.group_id and t.church_id = g.church_id and t.archived_at is null
  where g.membership_id = v_membership and g.group_type = 'tribe' and g.status = 'active'
  order by g.created_at, t.id
  limit 1;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', d.id,
           'leader', private.group_leader_label(v_church, 'dept_leader', 'department', d.id),
           'members', private.group_member_count(v_church, 'department', d.id))
         order by d.id), '[]'::jsonb)
    into v_departments
  from public.departments d
  where d.church_id = v_church and d.archived_at is null;

  return jsonb_build_object('church_id', v_church, 'tribe', v_tribe, 'departments', v_departments);
end;
$$;

revoke all on function public.my_church_groups(uuid) from public, anon, authenticated, service_role;
grant execute on function public.my_church_groups(uuid) to authenticated;

-- fidele_eglise, nouvelle version : les mêmes départements (RLS de la personne), enrichis du résumé ci-dessus.
-- Le résumé ne vaut que pour la même église (sinon, rien n'est ajouté).
create or replace function public.fidele_eglise(p_community uuid)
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
  v_groups jsonb;
  v_departments jsonb := '[]'::jsonb;
begin
  if v_person is null or not public.my_session_is_active() then
    return null;
  end if;
  select c.church_id, c.membership_id into v_church, v_membership from public.my_home_church(p_community) c;
  if v_church is not null then
    v_groups := public.my_church_groups(p_community);
    if (v_groups ->> 'church_id')::uuid is distinct from v_church then
      v_groups := null;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', d.id, 'name', d.name,
             'status', (select g.status from public.group_members g
                        where g.membership_id = v_membership and g.group_type = 'department'
                          and g.group_id = d.id and g.status in ('pending', 'active')
                        order by g.status = 'active' desc limit 1),
             'leader', s.summary ->> 'leader',
             'members', coalesce((s.summary ->> 'members')::integer, 0))
           order by d.name, d.id), '[]'::jsonb)
      into v_departments
    from public.departments d
    left join lateral (
      select e as summary from jsonb_array_elements(coalesce(v_groups -> 'departments', '[]'::jsonb)) e
      where (e ->> 'id')::uuid = d.id
    ) s on true
    where d.church_id = v_church and d.archived_at is null;
  end if;

  -- Sans appartenance active : la même forme qu'avant ({ church_id: null, departments: [] }), sans « tribe »
  return jsonb_build_object('church_id', v_church, 'departments', v_departments)
    || case when v_church is null then '{}'::jsonb else jsonb_build_object('tribe', v_groups -> 'tribe') end;
end;
$$;

revoke all on function public.fidele_eglise(uuid) from public, anon, authenticated, service_role;
grant execute on function public.fidele_eglise(uuid) to authenticated;
