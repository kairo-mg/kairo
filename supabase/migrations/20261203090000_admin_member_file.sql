-- Lot P6b · P6-04 · La fiche d'un fidèle dans l'administration en UN appel (hors plan, performance).
-- Avant : environ onze lectures l'une après l'autre (l'appartenance, puis la fiche, puis les groupes, le foyer en trois
-- étapes, les réglages, les droits sur les notes et les visites, l'historique, le parcours) : 18 appels et 113 ms de
-- premier octet en local, plusieurs secondes en préproduction. Ici, un seul objet jsonb.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Ses lectures directes (memberships, persons,
-- group_members, tribes, departments, household_members, church_settings, membership_status_history) passent par la
-- RLS de la personne connectée, exactement comme les lectures de la page avant elle ; les fonctions composées
-- (pastoral_note_permissions, can_access_pastoral_visits, membership_path, can_record_membership_step) gardent leurs
-- propres vérifications.
--
-- null : l'appartenance n'est pas dans cette église, ou la personne connectée ne la voit pas (hors de son périmètre) :
-- la page répond 404, sans rien révéler.
create function public.admin_member_file(p_church uuid, p_membership uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_membership jsonb;
  v_person_id uuid;
  v_consent_by uuid;
  v_status text;
  v_person jsonb;
  v_households uuid[];
  v_household jsonb := '[]'::jsonb;
  v_ids uuid[];
  v_path jsonb := '[]'::jsonb;
  v_can_record boolean := false;
begin
  select jsonb_build_object('id', m.id, 'person_id', m.person_id, 'status', m.status, 'consent_at', m.consent_at,
           'consent_by_person_id', m.consent_by_person_id, 'archived_at', m.archived_at),
         m.person_id, m.consent_by_person_id, m.status::text
    into v_membership, v_person_id, v_consent_by, v_status
  from public.memberships m
  where m.id = p_membership and m.church_id = p_church;
  if v_membership is null then
    return null;
  end if;
  select jsonb_build_object('first_name', p.first_name, 'last_name', p.last_name, 'sex', p.sex, 'email', p.email,
           'phone', p.phone, 'anonymized_at', p.anonymized_at)
    into v_person
  from public.persons p where p.id = v_person_id;
  if v_person is null then
    return null;
  end if;

  -- V03-05 · Le foyer : ses membres (même ordre que la page avant : « responsible » avant « child »)
  select array_agg(distinct h.household_id) into v_households
  from public.household_members h
  where h.person_id = v_person_id and h.church_id = p_church and h.archived_at is null;
  if v_households is not null then
    select coalesce(jsonb_agg(jsonb_build_object('person_id', h.person_id, 'relation', h.relation)
             order by h.relation desc, h.person_id), '[]'::jsonb)
      into v_household
    from public.household_members h
    where h.household_id = any (v_households) and h.archived_at is null;
  end if;
  -- Les personnes nommées sur la fiche : le foyer et le parent qui a consenti
  select array_agg(distinct x) into v_ids
  from (select (e ->> 'person_id')::uuid as x from jsonb_array_elements(v_household) e
        union select v_consent_by where v_consent_by is not null) ids;

  -- V05-08, V05-09 · Le parcours vers membre, pour un nouveau venu ou une personne de l'assemblée
  if v_status in ('newcomer', 'assembly') then
    select coalesce(jsonb_agg(to_jsonb(s) - 'ordinality' order by s.ordinality), '[]'::jsonb) into v_path
    from public.membership_path(p_membership) with ordinality s;
    v_can_record := coalesce(public.can_record_membership_step(p_membership), false);
  end if;

  return jsonb_build_object(
    'membership', v_membership,
    'person', v_person,
    'groups', (select coalesce(jsonb_agg(jsonb_build_object('group_type', g.group_type, 'group_id', g.group_id)
                 order by g.group_type, g.group_id), '[]'::jsonb)
               from public.group_members g where g.membership_id = p_membership and g.status = 'active'),
    'tribes', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name, t.id),
                 '[]'::jsonb)
               from public.tribes t where t.church_id = p_church and t.archived_at is null),
    'departments', (select coalesce(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name) order by d.name, d.id),
                      '[]'::jsonb)
                    from public.departments d where d.church_id = p_church),
    'household', v_household,
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name,
                 'last_name', p.last_name, 'birth_date', p.birth_date) order by p.id), '[]'::jsonb)
               from public.persons p where p.id = any (coalesce(v_ids, '{}'))),
    'people_memberships', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'person_id', m.person_id)
                             order by m.person_id), '[]'::jsonb)
                           from public.memberships m
                           where m.person_id = any (coalesce(v_ids, '{}')) and m.church_id = p_church
                             and m.archived_at is null),
    'notes_retention_years', (select s.notes_retention_years from public.church_settings s
                              where s.church_id = p_church),
    'note_permissions', (select to_jsonb(n) from public.pastoral_note_permissions(p_membership) n limit 1),
    'visit_access', coalesce(public.can_access_pastoral_visits(p_membership), false),
    'history', (select coalesce(jsonb_agg(to_jsonb(h) order by h.changed_at desc, h.id), '[]'::jsonb)
                from (select x.id, x.old_status, x.new_status, x.reason, x.changed_at
                      from public.membership_status_history x
                      where x.membership_id = p_membership
                      order by x.changed_at desc, x.id limit 20) h),
    'path', v_path,
    'can_record_step', v_can_record
  );
end;
$$;

revoke all on function public.admin_member_file(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_member_file(uuid, uuid) to authenticated;
