-- Lot H1 · La fiche d'un fidèle et son foyer, modifiables par l'administration (hors plan, audit du 30 novembre 2026).
-- Avant : l'administration ne pouvait corriger ni le nom, ni le téléphone, ni la date de naissance d'une personne, ni
-- la composition d'un foyer. Indispensable après l'import des vrais membres (V10-03).
--
-- Qui : l'accueil, le pasteur, le super admin de l'église (comme assign_tribe et create_welcome_membership), session
-- active et aal2 (has_role). L'accueil corrige le nom et les coordonnées ; le sexe et la date de naissance restent au
-- pasteur et au super admin (décision du lot 9 : la fiche de l'accueil se limite au nom et au contact).
-- Jamais :
--   - le courriel d'une personne qui a un COMPTE : il sert à sa connexion, elle seule le change (sinon, changer le
--     courriel d'un compte reviendrait à pouvoir le prendre) ;
--   - une fiche archivée ou anonymisée (V05-10, V05-11) ;
--   - une personne hors de cette église.
-- Une personne n'a qu'une fiche par communauté (persons) : la corriger depuis une église la corrige partout ; c'est la
-- même personne. Tout changement est journalisé par le déclencheur d'audit de persons et de household_members.
--
-- Les foyers (V03-05) : créer un foyer dont la personne est responsable (un adulte), y ajouter un enfant de cette
-- église avec l'accord du parent constaté par l'équipe, retirer un enfant, dissoudre le foyer. Rien n'est effacé : une
-- ligne retirée ou un foyer dissous est archivé (règle 5).

-- ---------------------------------------------------------------------------
-- 1. Lire ce qu'il faut pour modifier : la fiche (avec la date de naissance et « a un compte »), ses foyers dans cette
--    église, et les personnes qu'on peut y ajouter
-- ---------------------------------------------------------------------------
create function public.admin_person_household(p_church uuid, p_membership uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_m public.memberships;
  v_p public.persons;
  v_prive boolean;
  v_foyer uuid;
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into v_m from public.memberships where id = p_membership and church_id = p_church;
  if v_m.id is null then
    raise exception 'Fiche indisponible' using errcode = '42501';
  end if;
  select * into v_p from public.persons where id = v_m.person_id;
  v_prive := public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[]);
  -- Le foyer dont la personne est responsable dans cette église (au plus un, index unique)
  select h.id into v_foyer from public.households h
    where h.church_id = p_church and h.responsible_person_id = v_p.id and h.archived_at is null;

  return jsonb_build_object(
    'person', jsonb_build_object(
      'first_name', v_p.first_name,
      'last_name', v_p.last_name,
      'sex', case when v_prive then v_p.sex end,
      'birth_date', case when v_prive then v_p.birth_date end,
      'email', v_p.email,
      'phone', v_p.phone,
      'has_account', v_p.user_id is not null
    ),
    'can_edit', v_m.archived_at is null and v_p.anonymized_at is null,
    'can_edit_private', v_prive,
    'households', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id,
        'responsible_person_id', h.responsible_person_id,
        'members', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'id', hm.id,
            'person_id', hm.person_id,
            'first_name', p.first_name,
            'last_name', p.last_name,
            'relation', hm.relation,
            'membership_id', (select m2.id from public.memberships m2
                              where m2.person_id = hm.person_id and m2.church_id = p_church and m2.archived_at is null)
          ) order by hm.relation desc, p.last_name, p.first_name), '[]'::jsonb)
          from public.household_members hm join public.persons p on p.id = hm.person_id
          where hm.household_id = h.id and hm.archived_at is null
        )
      ) order by h.created_at)
      from public.households h
      where h.church_id = p_church and h.archived_at is null
        and exists (select 1 from public.household_members hm
                    where hm.household_id = h.id and hm.person_id = v_p.id and hm.archived_at is null)
    ), '[]'::jsonb),
    -- Qui peut devenir l'enfant de SON foyer : les personnes actives de cette église, hors de ce foyer (noms seulement)
    'candidates', case when v_foyer is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
        'membership_id', c.id, 'first_name', c.first_name, 'last_name', c.last_name
      ) order by c.last_name, c.first_name)
      from (
        select m.id, p.first_name, p.last_name
        from public.memberships m join public.persons p on p.id = m.person_id
        where m.church_id = p_church and m.archived_at is null and p.anonymized_at is null and p.id <> v_p.id
          and not exists (select 1 from public.household_members hm
                          where hm.household_id = v_foyer and hm.person_id = p.id and hm.archived_at is null)
        order by p.last_name, p.first_name
        limit 2000
      ) c
    ), '[]'::jsonb) end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Corriger la fiche. p_private : le sexe et la date de naissance sont-ils envoyés ? (pasteur et super admin)
-- ---------------------------------------------------------------------------
create function public.admin_update_person(
  p_church uuid,
  p_membership uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text,
  p_private boolean default false,
  p_sex text default null,
  p_birth_date date default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_m public.memberships;
  v_p public.persons;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_private and not public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Réservé au pasteur et au super admin' using errcode = '42501';
  end if;
  select * into v_m from public.memberships where id = p_membership and church_id = p_church and archived_at is null;
  if v_m.id is null then
    raise exception 'Fiche indisponible' using errcode = '42501';
  end if;
  select * into v_p from public.persons where id = v_m.person_id for update;
  if v_p.anonymized_at is not null then
    raise exception 'Fiche indisponible' using errcode = '42501';
  end if;
  if p_private and p_birth_date is not null and p_birth_date > current_date then
    raise exception 'Date de naissance invalide' using errcode = '23514';
  end if;
  -- Le courriel d'un compte : la personne le change elle-même (« Moi », V06-26)
  if v_p.user_id is not null and v_email is distinct from v_p.email then
    raise exception 'Courriel lié à un compte' using errcode = '23503';
  end if;
  -- Un courriel désigne une seule personne de la communauté (l'inscription s'y fie, décision 28)
  if v_email is not null and v_email is distinct from v_p.email and exists (
    select 1 from public.persons o
    where o.community_id = v_p.community_id and o.id <> v_p.id and o.email = v_email and o.anonymized_at is null
  ) then
    raise exception 'Courriel déjà utilisé' using errcode = '23505';
  end if;

  -- Les contraintes de la table vérifient le reste (longueurs, forme du courriel, sexe)
  update public.persons set
    first_name = btrim(p_first_name),
    last_name = btrim(p_last_name),
    phone = v_phone,
    email = v_email,
    sex = case when p_private then p_sex else sex end,
    birth_date = case when p_private then p_birth_date else birth_date end
  where id = v_p.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Les foyers
-- ---------------------------------------------------------------------------
-- La vérification commune : rôle, session, et l'appartenance ACTIVE dans cette église (renvoie la personne)
create function public.admin_household_person(p_church uuid, p_membership uuid)
returns public.persons language plpgsql stable security definer set search_path = '' as $$
declare v_p public.persons;
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select p.* into v_p from public.memberships m join public.persons p on p.id = m.person_id
    where m.id = p_membership and m.church_id = p_church and m.archived_at is null and p.anonymized_at is null;
  if v_p.id is null then
    raise exception 'Fiche indisponible' using errcode = '42501';
  end if;
  return v_p;
end;
$$;

-- Créer le foyer dont cette personne est responsable : un adulte (ou sans date de naissance connue)
create function public.admin_create_household(p_church uuid, p_membership uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_p public.persons; v_foyer uuid;
begin
  v_p := public.admin_household_person(p_church, p_membership);
  if v_p.birth_date is not null and v_p.birth_date > (current_date - interval '18 years')::date then
    raise exception 'Un responsable de foyer est majeur' using errcode = '23514';
  end if;
  if exists (select 1 from public.households h
             where h.church_id = p_church and h.responsible_person_id = v_p.id and h.archived_at is null) then
    raise exception 'Déjà responsable d''un foyer' using errcode = '23505';
  end if;
  insert into public.households (community_id, church_id, responsible_person_id)
    values (v_p.community_id, p_church, v_p.id) returning id into v_foyer;
  insert into public.household_members (community_id, church_id, household_id, person_id, relation)
    values (v_p.community_id, p_church, v_foyer, v_p.id, 'responsible');
  return v_foyer;
end;
$$;

-- Ajouter un enfant au foyer de ce responsable. p_consent : l'équipe atteste que le parent a donné son accord
-- (comme à l'inscription, V03-05) ; la date de cet accord est gardée sur la ligne du foyer.
create function public.admin_add_household_child(p_church uuid, p_responsible_membership uuid, p_child_membership uuid,
  p_consent boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_parent public.persons; v_enfant public.persons; v_foyer uuid;
begin
  v_parent := public.admin_household_person(p_church, p_responsible_membership);
  v_enfant := public.admin_household_person(p_church, p_child_membership);
  if p_consent is not true then
    raise exception 'Accord du parent exigé' using errcode = '23514';
  end if;
  if v_enfant.id = v_parent.id then
    raise exception 'Un responsable n''est pas son propre enfant' using errcode = '23514';
  end if;
  select h.id into v_foyer from public.households h
    where h.church_id = p_church and h.responsible_person_id = v_parent.id and h.archived_at is null
    for update;
  if v_foyer is null then
    raise exception 'Aucun foyer' using errcode = '23503';
  end if;
  if exists (select 1 from public.household_members hm
             where hm.household_id = v_foyer and hm.person_id = v_enfant.id and hm.archived_at is null) then
    raise exception 'Déjà dans ce foyer' using errcode = '23505';
  end if;
  insert into public.household_members (community_id, church_id, household_id, person_id, relation, parental_consent_at)
    values (v_parent.community_id, p_church, v_foyer, v_enfant.id, 'child', now());
end;
$$;

-- Retirer un enfant d'un foyer (la ligne est archivée). Le responsable ne se retire pas : on dissout le foyer.
create function public.admin_remove_household_member(p_church uuid, p_member uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ligne public.household_members;
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select hm.* into v_ligne from public.household_members hm join public.households h on h.id = hm.household_id
    where hm.id = p_member and hm.church_id = p_church and hm.archived_at is null and h.archived_at is null
    for update of hm;
  if v_ligne.id is null then
    raise exception 'Membre du foyer introuvable' using errcode = '42501';
  end if;
  if v_ligne.relation = 'responsible' then
    raise exception 'Le responsable reste : dissoudre le foyer' using errcode = '23503';
  end if;
  update public.household_members set archived_at = now() where id = v_ligne.id;
end;
$$;

-- Dissoudre le foyer de ce responsable : le foyer et ses lignes sont archivés (les fiches restent)
create function public.admin_archive_household(p_church uuid, p_responsible_membership uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_parent public.persons; v_foyer uuid;
begin
  v_parent := public.admin_household_person(p_church, p_responsible_membership);
  select h.id into v_foyer from public.households h
    where h.church_id = p_church and h.responsible_person_id = v_parent.id and h.archived_at is null
    for update;
  if v_foyer is null then
    raise exception 'Aucun foyer' using errcode = '23503';
  end if;
  update public.household_members set archived_at = now() where household_id = v_foyer and archived_at is null;
  update public.households set archived_at = now() where id = v_foyer;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Droits : les fonctions vérifient tout elles-mêmes ; la vérification commune n'est pas appelable seule
-- ---------------------------------------------------------------------------
revoke all on function
  public.admin_person_household(uuid, uuid),
  public.admin_update_person(uuid, uuid, text, text, text, text, boolean, text, date),
  public.admin_household_person(uuid, uuid),
  public.admin_create_household(uuid, uuid),
  public.admin_add_household_child(uuid, uuid, uuid, boolean),
  public.admin_remove_household_member(uuid, uuid),
  public.admin_archive_household(uuid, uuid)
from public, anon, authenticated, service_role;
grant execute on function
  public.admin_person_household(uuid, uuid),
  public.admin_update_person(uuid, uuid, text, text, text, text, boolean, text, date),
  public.admin_create_household(uuid, uuid),
  public.admin_add_household_child(uuid, uuid, uuid, boolean),
  public.admin_remove_household_member(uuid, uuid),
  public.admin_archive_household(uuid, uuid)
to authenticated;
