-- V04-14 · Fiche, foyer et présence dans la même transaction, après consentement.
-- Les invitations gardent le chemin historique sans preuve physique et ne pointent jamais une présence.
create function public.register_newcomer_with_attendance(
  p_church uuid,
  p_user uuid,
  p_first_name text,
  p_last_name text,
  p_sex text,
  p_email text,
  p_phone text,
  p_birth_date date,
  p_heard_from text,
  p_status public.membership_status,
  p_consent_version text,
  -- Les enfants : [{ "first_name": "...", "birth_date": "AAAA-MM-JJ" }], 10 au plus. Ils prennent le nom du parent.
  p_children jsonb default '[]'::jsonb,
  p_service uuid default null,
  p_scanned_at timestamptz default null
)
returns table (membership_id uuid, attendance_recorded boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_autonomy integer;
  v_person uuid;
  v_membership uuid;
  v_household uuid;
  v_child jsonb;
  v_child_name text;
  v_child_birth date;
  v_child_person uuid;
  v_attendance uuid;
begin
  select c.community_id into v_community from kairo.churches c where c.id = p_church and c.archived_at is null;
  if v_community is null then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  select s.youth_autonomy_age into v_autonomy from public.church_settings s where s.church_id = p_church;
  v_autonomy := coalesce(v_autonomy, 14);

  if p_status not in ('newcomer', 'visitor') then
    raise exception 'Une inscription crée un nouveau venu ou un visiteur' using errcode = 'check_violation';
  end if;
  if coalesce(btrim(p_consent_version), '') = '' then
    raise exception 'Pas de fiche sans consentement' using errcode = 'check_violation';
  end if;
  if p_email is null and p_phone is null then
    raise exception 'Un courriel ou un téléphone' using errcode = 'check_violation';
  end if;
  -- Sous l'âge d'autonomie : l'inscription passe par un parent, jamais seule
  if p_birth_date is not null and p_birth_date > (current_date - make_interval(years => v_autonomy)) then
    raise exception 'Un enfant est inscrit par un parent' using errcode = 'check_violation';
  end if;
  if jsonb_typeof(coalesce(p_children, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_children, '[]'::jsonb)) > 10 then
    raise exception 'Dix enfants au plus' using errcode = 'check_violation';
  end if;

  -- Une fiche de cette communauté a déjà ce courriel : rien n'est écrit, ni le parent ni les enfants (V03-03)
  if p_email is not null and exists (
    select 1 from public.persons p where p.community_id = v_community and p.email = lower(btrim(p_email))
  ) then
    return query select null::uuid, false;
    return;
  end if;

  insert into public.persons (community_id, user_id, first_name, last_name, sex, email, phone, birth_date)
  values (v_community, p_user, btrim(p_first_name), btrim(p_last_name), p_sex, lower(btrim(p_email)),
          nullif(btrim(p_phone), ''), p_birth_date)
  returning id into v_person;

  insert into public.memberships (
    community_id, church_id, person_id, status, is_home_church, consent_version, consent_at, heard_from
  ) values (
    v_community, p_church, v_person, p_status, p_status = 'newcomer', btrim(p_consent_version), now(), p_heard_from
  ) returning id into v_membership;

  -- La présence n'est tentée qu'après le consentement et pour une fiche réellement nouvelle.
  if exists(select 1 from public.services where id=p_service and church_id=p_church) then
    v_attendance := public.record_proven_attendance(p_service,v_person,v_person,p_scanned_at);
  end if;

  if jsonb_array_length(coalesce(p_children, '[]'::jsonb)) > 0 then
    insert into public.households (community_id, church_id, responsible_person_id)
    values (v_community, p_church, v_person) returning id into v_household;
    insert into public.household_members (community_id, church_id, household_id, person_id, relation)
    values (v_community, p_church, v_household, v_person, 'responsible');

    for v_child in select * from jsonb_array_elements(p_children) loop
      v_child_name := btrim(v_child ->> 'first_name');
      v_child_birth := (v_child ->> 'birth_date')::date;
      if v_child_birth is null or v_child_birth > current_date
         or v_child_birth <= (current_date - make_interval(years => v_autonomy)) then
        -- À partir de l'âge d'autonomie, le jeune s'inscrit lui-même (son invitation : P, 2027)
        raise exception 'Un enfant inscrit par un parent a moins de % ans', v_autonomy using errcode = 'check_violation';
      end if;

      insert into public.persons (community_id, user_id, first_name, last_name, birth_date)
      values (v_community, null, v_child_name, btrim(p_last_name), v_child_birth)
      returning id into v_child_person;

      -- Le consentement du PARENT, avec son identité ; l'église de l'enfant suit celle du parent
      insert into public.memberships (
        community_id, church_id, person_id, status, is_home_church, consent_version, consent_at, consent_by_person_id
      ) values (
        v_community, p_church, v_child_person, 'child', p_status = 'newcomer', btrim(p_consent_version), now(), v_person
      );
      insert into public.household_members (
        community_id, church_id, household_id, person_id, relation, parental_consent_at
      ) values (v_community, p_church, v_household, v_child_person, 'child', now());
      -- Le parent choisit chaque enfant présent ; l'inscription seule ne vaut jamais pointage.
      if v_attendance is not null and v_child -> 'present' = 'true'::jsonb then
        perform public.record_proven_attendance(p_service,v_child_person,v_person,p_scanned_at);
      end if;
    end loop;
  end if;

  return query select v_membership, v_attendance is not null;
end;
$$;

revoke all on function public.register_newcomer_with_attendance(uuid,uuid,text,text,text,text,text,date,text,public.membership_status,text,jsonb,uuid,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.register_newcomer_with_attendance(uuid,uuid,text,text,text,text,text,date,text,public.membership_status,text,jsonb,uuid,timestamptz) to service_role;

-- Le chemin historique (invitations comprises) délègue à la même validation, sans aucune preuve de présence.
-- Cette compatibilité évite deux implémentations de la création d'un foyer à maintenir en parallèle.
create or replace function public.register_newcomer(
  p_church uuid,p_user uuid,p_first_name text,p_last_name text,p_sex text,p_email text,p_phone text,
  p_birth_date date,p_heard_from text,p_status public.membership_status,p_consent_version text,p_children jsonb default '[]'::jsonb
) returns uuid language sql security definer set search_path = '' as $$
  select membership_id from public.register_newcomer_with_attendance(
    p_church,p_user,p_first_name,p_last_name,p_sex,p_email,p_phone,p_birth_date,p_heard_from,p_status,p_consent_version,p_children
  );
$$;
revoke all on function public.register_newcomer(uuid,uuid,text,text,text,text,text,date,text,public.membership_status,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.register_newcomer(uuid,uuid,text,text,text,text,text,date,text,public.membership_status,text,jsonb) to service_role;
