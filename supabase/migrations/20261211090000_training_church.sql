-- V07-12 · Le mode formation (cahier 4.15 ; décisions de Melki du 1er décembre 2026, option A et choix b).
--
-- Une église `is_training` dans la MÊME communauté, remplie de données fictives (noms inventés, aucun courriel). Elle
-- est isolée par les mêmes règles que toute église : un rôle n'y vaut que pour elle (church_id), jamais pour l'église
-- réelle, et inversement. La planche v1.6 donne son bandeau et son nom dans le sélecteur (« Mode formation »).
--
--   - open_training_church : le super admin d'une église RÉELLE de la communauté l'ouvre. La première fois, elle est
--     créée et remplie ; chaque fois, la personne y reçoit le rôle super admin (option A : c'est lui qui y entre
--     d'abord, puis donne les rôles).
--   - add_training_member : le super admin de l'église de formation y ajoute un membre de l'église réelle qui a un
--     COMPTE, même sans rôle (choix b), avec un rôle de toute l'église. Les rôles de tribu ou de département se donnent
--     ensuite par l'écran des rôles, comme dans une vraie église.
--   - Rien ne part de cette église : ni invitation (refusée), ni QR d'entrée (refusé), ni courriel d'annonce, ni
--     notification poussée (mises « skipped » avant même d'entrer dans les files), ni avis de changement de rôle ou
--     d'accès sensible (aucun destinataire). Elle n'est jamais l'église d'un fidèle (my_home_church), ni l'église active
--     choisie d'office dans l'administration (admin_context la met en dernier).
-- Règle 12 : les fonctions existantes modifiées ici sont RECRÉÉES (create or replace), leurs migrations restent.

-- ---------------------------------------------------------------------------
-- 1. Est-ce une église de formation ? (lu par admin_context et les gardes ci-dessous ; un booléen, rien d'autre)
-- ---------------------------------------------------------------------------
create function public.is_training_church(p_church uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.is_training from kairo.churches c where c.id = p_church), false);
$$;

-- ---------------------------------------------------------------------------
-- 2. Rien ne part d'une église de formation (gardes dans la base, pas seulement dans l'interface)
-- ---------------------------------------------------------------------------
create function private.training_refuse_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_training_church(new.church_id) then
    raise exception 'Mode formation : aucune invitation ne part' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger training_no_invitation before insert on public.invitations
  for each row execute function private.training_refuse_invitation();
create trigger training_no_invitation before insert on public.member_invitations
  for each row execute function private.training_refuse_invitation();

create function private.training_skip_message_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_training_church(new.church_id) then
    new.email_status := 'skipped';
    new.push_status := 'skipped';
  end if;
  return new;
end;
$$;
create trigger training_no_delivery before insert or update of email_status, push_status on public.message_recipients
  for each row execute function private.training_skip_message_delivery();

create function private.training_skip_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.is_training_church(new.church_id) then
    new.status := 'skipped';
  end if;
  return new;
end;
$$;
create trigger training_no_push before insert or update of status on public.push_deliveries
  for each row execute function private.training_skip_push();

-- Le QR de l'entrée : refusé (un fidèle réel ne doit jamais s'inscrire ni pointer dans l'église de formation)
create or replace function public.church_entry_slug(p_church uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Seuls l''accueil, le pasteur et le super admin affichent le QR de l''entrée'
      using errcode = 'insufficient_privilege';
  end if;
  if public.is_training_church(p_church) then
    raise exception 'Mode formation : pas de QR d''entrée' using errcode = 'insufficient_privilege';
  end if;
  return (select c.slug from kairo.churches c where c.id = p_church and c.archived_at is null);
end;
$$;

-- Les avis par courriel : aucun destinataire dans une église de formation
create or replace function public.role_change_recipients(p_church uuid, p_person uuid)
returns table (kind text, email text, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'principal', p.email, p.first_name
  from public.member_roles r
  join public.memberships m on m.id = r.membership_id
  join public.persons p on p.id = m.person_id
  where public.has_role(p_church, array['super_admin', 'pastor']::public.app_role[])
    and not public.is_training_church(p_church)
    and r.church_id = p_church and r.is_lead and r.archived_at is null and p.email is not null
  union all
  select 'person', p.email, p.first_name
  from public.persons p
  where public.has_role(p_church, array['super_admin', 'pastor']::public.app_role[])
    and not public.is_training_church(p_church)
    and p.id = p_person and p.email is not null
    and exists (select 1 from public.memberships m where m.person_id = p.id and m.church_id = p_church);
$$;

create or replace function public.sensitive_access_recipients(p_grant uuid)
returns table(email text,first_name text,grantee_name text,scope text,revoked boolean,expires_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare g public.sensitive_access_grants;
begin
  select * into g from public.sensitive_access_grants where id=p_grant;
  if not found or not public.is_principal_pastor(g.church_id) or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode='42501'; end if;
  if public.is_training_church(g.church_id) then return; end if;
  return query select distinct p.email,p.first_name,target.first_name||' '||target.last_name,g.scope,g.revoked_at is not null,g.expires_at
    from public.persons p cross join public.memberships tm join public.persons target on target.id=tm.person_id
    where tm.id=g.grantee_membership_id and p.email is not null and (
      p.id=target.id or exists(select 1 from public.member_roles r join public.memberships m on m.id=r.membership_id
        where m.person_id=p.id and m.church_id=g.church_id and m.archived_at is null
          and r.role='pastor' and r.is_lead and r.archived_at is null));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Jamais l'église d'un fidèle ; jamais l'église active choisie d'office
-- ---------------------------------------------------------------------------
create or replace function public.my_home_church(p_community uuid)
returns table (person_id uuid, membership_id uuid, church_id uuid, church_name text, timezone text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, m.id, c.id, c.name, c.timezone
  from public.persons p
  join public.memberships m on m.person_id = p.id and m.community_id = p.community_id and m.archived_at is null
  join kairo.churches c on c.id = m.church_id and c.archived_at is null and not c.is_training
  where p.community_id = p_community
    and p.id = public.current_person_id(p_community)
    and p.anonymized_at is null
    and public.my_session_is_active()
  order by m.is_home_church desc, m.joined_at asc, m.id
  limit 1;
$$;

-- admin_context (P6-01) : la liste des églises de formation administrées (training_church_ids) ; les églises réelles d'abord, et l'église active
-- par défaut est la première RÉELLE. Le reste est inchangé.
create or replace function public.admin_context(p_community uuid, p_active_church uuid default null)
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
  v_training jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'timezone', c.timezone,
           'is_super_admin', coalesce(c.is_super_admin, false))
           order by public.is_training_church(c.id), c.name, c.id), '[]'::jsonb)
    into v_churches
  from public.admin_churches(p_community) c;

  select coalesce(jsonb_agg(c.id order by c.id), '[]'::jsonb) into v_training
  from public.admin_churches(p_community) c where public.is_training_church(c.id);

  if not public.my_session_is_active() then
    return jsonb_build_object('session_active', false, 'churches', v_churches, 'active_church_id', null,
      'person', null, 'roles', '[]'::jsonb, 'is_principal_pastor', false, 'modules', '[]'::jsonb,
      'sensitive_notes', false);
  end if;

  -- L'église active : le choix s'il est administré, sinon la première (réelles d'abord, puis par nom)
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
      and coalesce(public.has_sensitive_access(v_active, 'pastoral_notes'), false),
    'training_church_ids', v_training
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Les données fictives d'une église de formation neuve (appelée une seule fois, par open_training_church)
-- ---------------------------------------------------------------------------
create function private.fill_training_church(p_church uuid, p_recorder uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_c kairo.churches;
  v_tribes uuid[] := array[gen_random_uuid(), gen_random_uuid()];
  v_dept uuid := gen_random_uuid();
  v_type uuid := gen_random_uuid();
  v_schedule uuid := gen_random_uuid();
  v_cat uuid := gen_random_uuid();
  v_method uuid := gen_random_uuid();
  v_prenoms text[] := array['Aline', 'Bruno', 'Carole', 'Daniel', 'Estelle', 'Fabrice', 'Gisèle', 'Hervé', 'Inès',
    'Jonas', 'Karine', 'Luc', 'Maëlle', 'Noël', 'Olivia', 'Pascal', 'Rosine', 'Samuel', 'Thérèse', 'Yannick'];
  v_noms text[] := array['Exemple', 'Fictif', 'Essai', 'Modèle', 'Pratique'];
  v_personnes uuid[] := '{}';
  v_appartenances uuid[] := '{}';
  v_p uuid;
  v_m uuid;
  v_dimanche timestamptz;
  i integer;
  s integer;
begin
  select * into v_c from kairo.churches where id = p_church;

  -- Vingt fiches inventées, sans courriel ni téléphone : rien ne peut les joindre
  for i in 1 .. 20 loop
    v_p := gen_random_uuid();
    v_m := gen_random_uuid();
    insert into public.persons (id, community_id, first_name, last_name, sex)
      values (v_p, v_c.community_id, v_prenoms[i], v_noms[1 + (i % 5)], case when i % 2 = 0 then 'male' else 'female' end);
    insert into public.memberships (id, community_id, church_id, person_id, status, joined_at)
      values (v_m, v_c.community_id, p_church, v_p,
              (case when i <= 14 then 'member' when i <= 17 then 'assembly' else 'newcomer' end)::public.membership_status,
              now() - make_interval(days => 400 - i * 15));
    v_personnes := v_personnes || v_p;
    v_appartenances := v_appartenances || v_m;
  end loop;

  -- Deux tribus, un département
  insert into public.tribes (id, community_id, church_id, name) values
    (v_tribes[1], v_c.community_id, p_church, 'Tribu Est (formation)'),
    (v_tribes[2], v_c.community_id, p_church, 'Tribu Ouest (formation)');
  insert into public.departments (id, community_id, church_id, name)
    values (v_dept, v_c.community_id, p_church, 'Chorale (formation)');
  insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
    select v_c.community_id, p_church, v_appartenances[g], 'tribe', v_tribes[1 + (g % 2)], 'active'
    from generate_series(1, 16) g;
  insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
    select v_c.community_id, p_church, v_appartenances[g], 'department', v_dept, 'active'
    from generate_series(1, 6) g;

  -- Le culte du dimanche : huit semaines passées (avec présences) et deux à venir
  insert into public.service_types (id, community_id, church_id, name)
    values (v_type, v_c.community_id, p_church, 'Culte du dimanche');
  insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start,
      duration_minutes, audience, recurrence_rule, location)
    values (v_schedule, v_c.community_id, p_church, v_type, 'Culte du dimanche',
      date_trunc('week', now() at time zone v_c.timezone)::timestamp - interval '1 day' + interval '10 hours',
      120, 'church', 'FREQ=WEEKLY;BYDAY=SU', 'Salle principale (formation)');
  for s in -8 .. 2 loop
    v_dimanche := (date_trunc('week', now() at time zone v_c.timezone)::timestamp - interval '1 day'
                   + interval '10 hours' + make_interval(weeks => s)) at time zone v_c.timezone;
    insert into public.services (community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
        occurrence_at, audience, recurrence_rule, location)
      values (v_c.community_id, p_church, v_schedule, v_type, 'Culte du dimanche', v_dimanche,
        v_dimanche + interval '2 hours', v_dimanche, 'church', 'FREQ=WEEKLY;BYDAY=SU', 'Salle principale (formation)');
  end loop;
  -- Présences : chacun manque un dimanche sur quelques-uns ; les trois derniers sont absents depuis un mois
  insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor, recorded_by,
      recorded_at)
    select v_c.community_id, p_church, sv.id, v_personnes[g], 'manual', false, p_recorder, sv.starts_at + interval '5 minutes'
    from public.services sv
    cross join generate_series(1, 20) g
    where sv.church_id = p_church and sv.starts_at < now()
      and (g + extract(day from sv.starts_at)::integer) % 4 <> 0
      and not (g > 17 and sv.starts_at > now() - interval '30 days');

  -- Dons : une catégorie, un mode, une quête par dimanche passé et quelques dons nominatifs
  insert into public.donation_categories (id, community_id, church_id, name, position)
    values (v_cat, v_c.community_id, p_church, 'Offrande', 0);
  insert into public.payment_methods (id, community_id, church_id, name, position)
    values (v_method, v_c.community_id, p_church, 'Comptant', 0);
  insert into public.donations (community_id, church_id, service_id, category_id, payment_method_id, amount_cents,
      currency, donated_on, person_id, recorded_by)
    select v_c.community_id, p_church, sv.id, v_cat, v_method, 25000 + (extract(day from sv.starts_at)::integer * 1000),
      v_c.currency, (sv.starts_at at time zone v_c.timezone)::date, null, p_recorder
    from public.services sv where sv.church_id = p_church and sv.starts_at < now();
  insert into public.donations (community_id, church_id, category_id, payment_method_id, amount_cents, currency,
      donated_on, person_id, recorded_by)
    select v_c.community_id, p_church, v_cat, v_method, 5000 * g, v_c.currency,
      (now() at time zone v_c.timezone)::date - g * 7, v_personnes[g], p_recorder
    from generate_series(1, 5) g;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Ouvrir le mode formation (le super admin d'une église réelle de la communauté)
-- ---------------------------------------------------------------------------
create function public.open_training_church(p_community uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_person uuid;
  v_reelle kairo.churches;
  v_training uuid;
  v_membership uuid;
begin
  if not public.my_session_is_active() or not public.has_aal2() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  v_person := public.current_person_id(p_community);
  -- Une église réelle de la communauté où la personne est super admin
  select c.* into v_reelle from kairo.churches c
  where c.community_id = p_community and not c.is_training and c.archived_at is null
    and public.has_role(c.id, array['super_admin']::public.app_role[])
  order by c.name, c.id limit 1;
  if v_person is null or v_reelle.id is null then
    raise exception 'Seul le super admin ouvre le mode formation' using errcode = '42501';
  end if;

  -- Verrou : deux ouvertures en même temps ne créent pas deux églises de formation
  perform pg_advisory_xact_lock(hashtext('training:' || p_community::text));
  select c.id into v_training from kairo.churches c
  where c.community_id = p_community and c.is_training and c.archived_at is null
  order by c.created_at limit 1;

  if v_training is null then
    insert into kairo.churches (community_id, territory_id, cell_id, slug, name, city, country, locale, timezone,
        currency, is_training)
      values (p_community, v_reelle.territory_id, v_reelle.cell_id,
        'formation-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8), 'Mode formation', v_reelle.city,
        v_reelle.country, v_reelle.locale, v_reelle.timezone, v_reelle.currency, true)
      returning id into v_training;
    perform private.fill_training_church(v_training, v_person);
  end if;

  -- La personne y est super admin (une appartenance, un rôle ; rien en double)
  select m.id into v_membership from public.memberships m
  where m.church_id = v_training and m.person_id = v_person and m.archived_at is null;
  if v_membership is null then
    insert into public.memberships (community_id, church_id, person_id, status)
      values (p_community, v_training, v_person, 'member') returning id into v_membership;
  end if;
  if not exists (select 1 from public.member_roles r where r.membership_id = v_membership
                 and r.role = 'super_admin' and r.archived_at is null) then
    insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
      values (p_community, v_training, v_membership, 'super_admin', 'church', null, false);
  end if;
  return v_training;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Ajouter un membre de l'équipe (choix b : tout membre d'une église réelle qui a un COMPTE)
-- ---------------------------------------------------------------------------
create function public.training_candidates(p_church uuid)
returns table (person_id uuid, first_name text, last_name text, roles text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.my_session_is_active() or not public.has_aal2() or not public.is_training_church(p_church)
     or not public.has_role(p_church, array['super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return query
    select p.id, p.first_name, p.last_name,
      coalesce((select array_agg(distinct r.role::text order by r.role::text) from public.memberships tm
                join public.member_roles r on r.membership_id = tm.id and r.archived_at is null
                where tm.church_id = p_church and tm.person_id = p.id and tm.archived_at is null), '{}')
    from public.persons p
    join kairo.churches t on t.id = p_church
    where p.community_id = t.community_id and p.user_id is not null and p.anonymized_at is null
      and exists (select 1 from public.memberships m join kairo.churches c on c.id = m.church_id
                  where m.person_id = p.id and m.archived_at is null and not c.is_training and c.archived_at is null
                    and c.community_id = t.community_id)
    order by p.last_name, p.first_name, p.id;
end;
$$;

create function public.add_training_member(p_church uuid, p_person uuid, p_role public.app_role)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_community uuid;
  v_membership uuid;
  v_role uuid;
begin
  if not public.my_session_is_active() or not public.has_aal2() or not public.is_training_church(p_church)
     or not public.has_role(p_church, array['super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_role not in ('pastor', 'treasurer', 'welcome', 'media', 'super_admin') then
    raise exception 'Ce rôle se donne par l''écran des rôles' using errcode = 'check_violation';
  end if;
  select community_id into v_community from kairo.churches where id = p_church;
  if not exists (select 1 from public.training_candidates(p_church) c where c.person_id = p_person) then
    raise exception 'Personne introuvable' using errcode = '42501';
  end if;

  select m.id into v_membership from public.memberships m
  where m.church_id = p_church and m.person_id = p_person and m.archived_at is null;
  if v_membership is null then
    insert into public.memberships (community_id, church_id, person_id, status)
      values (v_community, p_church, p_person, 'member') returning id into v_membership;
  end if;
  select r.id into v_role from public.member_roles r
  where r.membership_id = v_membership and r.role = p_role and r.archived_at is null;
  if v_role is null then
    -- Le premier pasteur de la formation en est le pasteur principal : les écrans qui l'exigent marchent aussi
    insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
      values (v_community, p_church, v_membership, p_role, 'church', null,
        p_role = 'pastor' and not exists (select 1 from public.member_roles r where r.church_id = p_church
                                          and r.is_lead and r.archived_at is null))
      returning id into v_role;
  end if;
  return v_role;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Droits
-- ---------------------------------------------------------------------------
revoke all on function public.is_training_church(uuid), private.training_refuse_invitation(),
  private.training_skip_message_delivery(), private.training_skip_push(), private.fill_training_church(uuid, uuid),
  public.open_training_church(uuid), public.training_candidates(uuid),
  public.add_training_member(uuid, uuid, public.app_role) from public, anon, authenticated, service_role;
grant execute on function public.is_training_church(uuid), public.open_training_church(uuid),
  public.training_candidates(uuid), public.add_training_member(uuid, uuid, public.app_role) to authenticated;
