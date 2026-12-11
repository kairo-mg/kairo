-- Lot R8 · Remplacement d'urgence du pasteur principal ou d'un super admin (décision 37).
--
-- Le cas : la personne n'est plus joignable (départ, décès, compte perdu ou volé). Le pasteur principal ne peut plus
-- transférer son rôle lui-même (transfer_principal_pastor), le super admin ne peut plus inviter son successeur. Sans
-- cette procédure, il faudrait du SQL à la main sur la base de production.
--
-- Les mesures du « bris de glace », validées par Melki le 11 décembre 2026 :
--   1. Contacts de confiance : l'église désigne à l'avance au moins DEUX personnes de l'église (church_trusted_contacts)
--      que Kaïro appelle pour confirmer une demande. Sans eux, aucune demande n'est possible.
--   2. Vérification par un autre canal : la demande est confirmée par un contact de confiance, au téléphone, en personne
--      ou en visio. Un courriel seul ne suffit jamais. Ni la personne remplacée ni la remplaçante ne peuvent confirmer.
--   3. Délai de 72 heures : le remplacement ne s'applique pas avant 72 h après la demande. Les responsables, la personne
--      remplacée et les contacts sont avertis par courriel dès la demande (le script) : une fraude a le temps d'être
--      arrêtée (annulation).
-- S'y ajoutent : un motif obligatoire ; deux signatures chez Kaïro (la personne qui confirme n'est pas celle qui a
-- demandé) ; tout est journalisé (audit_log) ; les délégations sensibles données par l'ancien titulaire sont listées
-- pour que le nouveau pasteur principal les revoie (Accès particuliers). Elles ne sont pas retirées d'office : elles
-- ont été données à d'autres personnes, pour leur travail.
--
-- Limite connue (jusqu'à la console, 1.1.0, décision 20) : les deux signatures sont des NOMS d'opérateurs saisis dans
-- le script, qui utilise la même clé secrète. La base refuse le même nom deux fois ; la règle des deux personnes
-- réelles est tenue par la procédure (docs/guides/INCIDENT.md). La console la tiendra par des comptes kairo.staff.
--
-- Écriture : seulement par les fonctions ci-dessous (SECURITY DEFINER), réservées à la clé secrète (service_role).
-- Personne, pas même la clé secrète, n'écrit directement dans les deux tables. Aucune lecture par l'application :
-- RLS activée, aucune politique, aucun GRANT (règle 1).
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. Les contacts de confiance : des personnes de l'église (une appartenance active)
-- ---------------------------------------------------------------------------
create table public.church_trusted_contacts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  membership_id uuid not null,
  -- Ce qui la rend fiable aux yeux de l'église (ex. : « ancien, conseil de l'église »)
  note text not null check (length(btrim(note)) between 3 and 200),
  -- L'opérateur Kaïro qui l'a enregistrée, d'après la demande écrite de l'église
  added_by text not null check (length(btrim(added_by)) between 2 and 100),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  archived_by text check (length(btrim(archived_by)) between 2 and 100),
  check ((archived_at is null) = (archived_by is null)),
  foreign key (community_id, church_id, membership_id)
    references public.memberships (community_id, church_id, id) on delete restrict
);

create unique index church_trusted_contacts_one_active_idx
  on public.church_trusted_contacts (church_id, membership_id) where archived_at is null;
create index church_trusted_contacts_community_id_idx on public.church_trusted_contacts (community_id);
create index church_trusted_contacts_church_id_idx on public.church_trusted_contacts (church_id);
create index church_trusted_contacts_membership_id_idx on public.church_trusted_contacts (membership_id);

alter table public.church_trusted_contacts enable row level security;
revoke all on public.church_trusted_contacts from public, anon, authenticated, service_role;

create trigger audit after insert or update or delete on public.church_trusted_contacts
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 2. Les demandes de remplacement
-- ---------------------------------------------------------------------------
create table public.emergency_replacements (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  role text not null check (role in ('principal_pastor', 'super_admin')),
  -- Le rôle remplacé (pasteur principal, ou super admin de l'église) et la personne qui le reçoit
  outgoing_role_id uuid not null references public.member_roles (id) on delete restrict,
  incoming_person_id uuid not null,
  reason text not null check (length(btrim(reason)) between 10 and 1000),
  requested_by text not null check (length(btrim(requested_by)) between 2 and 100),
  requested_at timestamptz not null default now(),
  effective_after timestamptz not null,
  -- La confirmation : par un contact de confiance, sur un autre canal, signée par un AUTRE opérateur
  confirmed_contact_id uuid references public.church_trusted_contacts (id) on delete restrict,
  confirmed_channel text check (confirmed_channel in ('telephone', 'en_personne', 'visio')),
  confirmed_by text check (length(btrim(confirmed_by)) between 2 and 100),
  confirmed_at timestamptz,
  applied_by text check (length(btrim(applied_by)) between 2 and 100),
  applied_at timestamptz,
  new_role_id uuid references public.member_roles (id) on delete restrict,
  cancelled_by text check (length(btrim(cancelled_by)) between 2 and 100),
  cancelled_at timestamptz,
  cancel_reason text check (length(btrim(cancel_reason)) between 3 and 500),
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, incoming_person_id) references public.persons (community_id, id) on delete restrict,
  check (effective_after >= requested_at + interval '72 hours'),
  check ((confirmed_at is null) = (confirmed_by is null)
    and (confirmed_at is null) = (confirmed_contact_id is null)
    and (confirmed_at is null) = (confirmed_channel is null)),
  check (confirmed_by is null or lower(btrim(confirmed_by)) <> lower(btrim(requested_by))),
  check ((applied_at is null) = (applied_by is null) and (applied_at is null) = (new_role_id is null)),
  check (applied_at is null or (confirmed_at is not null and applied_at >= effective_after)),
  check ((cancelled_at is null) = (cancelled_by is null) and (cancelled_at is null) = (cancel_reason is null)),
  check (applied_at is null or cancelled_at is null)
);

-- Une seule demande en cours par église et par rôle
create unique index emergency_replacements_one_pending_idx
  on public.emergency_replacements (church_id, role) where applied_at is null and cancelled_at is null;
create index emergency_replacements_community_id_idx on public.emergency_replacements (community_id);
create index emergency_replacements_church_id_idx on public.emergency_replacements (church_id);
create index emergency_replacements_outgoing_role_id_idx on public.emergency_replacements (outgoing_role_id);
create index emergency_replacements_incoming_person_id_idx on public.emergency_replacements (incoming_person_id);
create index emergency_replacements_confirmed_contact_id_idx on public.emergency_replacements (confirmed_contact_id);
create index emergency_replacements_new_role_id_idx on public.emergency_replacements (new_role_id);

alter table public.emergency_replacements enable row level security;
revoke all on public.emergency_replacements from public, anon, authenticated, service_role;

create trigger audit after insert or update or delete on public.emergency_replacements
  for each row execute function public.audit_trigger();

-- L'historique est gardé : jamais effacé
create function private.guard_emergency_history()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Historique conservé : on archive ou on annule, on n''efface pas' using errcode = '42501';
end;
$$;
revoke all on function private.guard_emergency_history() from public, anon, authenticated, service_role;
create trigger guard_history before delete on public.church_trusted_contacts
  for each row execute function private.guard_emergency_history();
create trigger guard_history before delete on public.emergency_replacements
  for each row execute function private.guard_emergency_history();

-- ---------------------------------------------------------------------------
-- 3. Les contacts de confiance : ajouter, retirer
-- ---------------------------------------------------------------------------
create function public.add_trusted_contact(p_church uuid, p_person uuid, p_note text, p_added_by text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
  v_id uuid;
begin
  if not exists (select 1 from kairo.churches c where c.id = p_church and c.archived_at is null) then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  select m.* into v_membership from public.memberships m
  where m.church_id = p_church and m.person_id = p_person and m.archived_at is null;
  if v_membership.id is null then
    raise exception 'Cette personne n''est pas membre de cette église' using errcode = 'no_data_found';
  end if;
  if not exists (select 1 from public.persons p where p.id = p_person and (p.phone is not null or p.email is not null)) then
    raise exception 'Un contact de confiance doit avoir un téléphone ou un courriel sur sa fiche' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.church_trusted_contacts t
             where t.church_id = p_church and t.membership_id = v_membership.id and t.archived_at is null) then
    raise exception 'Cette personne est déjà un contact de confiance de cette église' using errcode = 'unique_violation';
  end if;

  insert into public.church_trusted_contacts (community_id, church_id, membership_id, note, added_by)
  values (v_membership.community_id, p_church, v_membership.id, btrim(p_note), btrim(p_added_by))
  returning id into v_id;
  return v_id;
end;
$$;

create function public.archive_trusted_contact(p_contact uuid, p_archived_by text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.church_trusted_contacts
  set archived_at = now(), archived_by = btrim(p_archived_by)
  where id = p_contact and archived_at is null;
  if not found then
    raise exception 'Contact de confiance inconnu ou déjà retiré' using errcode = 'no_data_found';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. La demande, la confirmation, l'annulation
-- ---------------------------------------------------------------------------
-- Le rôle actif remplacé : le pasteur principal, ou un super admin de l'église, de cette personne
create function private.emergency_outgoing_role(p_church uuid, p_role text, p_person uuid)
returns public.member_roles
language sql
stable
set search_path = ''
as $$
  select r.* from public.member_roles r
  join public.memberships m on m.id = r.membership_id
  where r.church_id = p_church and m.person_id = p_person and r.archived_at is null and r.scope_type = 'church'
    and ((p_role = 'principal_pastor' and r.role = 'pastor' and r.is_lead)
      or (p_role = 'super_admin' and r.role = 'super_admin'));
$$;
revoke all on function private.emergency_outgoing_role(uuid, text, uuid) from public, anon, authenticated, service_role;

create function public.request_emergency_replacement(
  p_church uuid,
  p_role text,
  p_outgoing_person uuid,
  p_incoming_person uuid,
  p_reason text,
  p_requested_by text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church kairo.churches;
  v_outgoing public.member_roles;
  v_now timestamptz := now();
  v_id uuid;
begin
  select c.* into v_church from kairo.churches c where c.id = p_church and c.archived_at is null;
  if v_church.id is null then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  if p_role is null or p_role not in ('principal_pastor', 'super_admin') then
    raise exception 'Rôle à remplacer : principal_pastor ou super_admin' using errcode = 'check_violation';
  end if;
  if (select count(*) from public.church_trusted_contacts t
      join public.memberships m on m.id = t.membership_id
      where t.church_id = p_church and t.archived_at is null and m.archived_at is null
        and m.person_id <> p_outgoing_person and m.person_id <> p_incoming_person) < 2 then
    raise exception 'L''église doit avoir au moins deux contacts de confiance, autres que les personnes concernées'
      using errcode = 'check_violation';
  end if;
  v_outgoing := private.emergency_outgoing_role(p_church, p_role, p_outgoing_person);
  if v_outgoing.id is null then
    raise exception 'Cette personne n''a pas ce rôle dans cette église' using errcode = 'no_data_found';
  end if;
  if p_incoming_person = p_outgoing_person then
    raise exception 'La personne qui reçoit le rôle est une autre personne' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.persons p where p.id = p_incoming_person and p.community_id = v_church.community_id) then
    raise exception 'Personne inconnue dans cette communauté' using errcode = 'no_data_found';
  end if;
  if (private.emergency_outgoing_role(p_church, p_role, p_incoming_person)).id is not null then
    raise exception 'Cette personne a déjà ce rôle' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from public.emergency_replacements e
             where e.church_id = p_church and e.role = p_role and e.applied_at is null and e.cancelled_at is null) then
    raise exception 'Une demande est déjà en cours pour ce rôle dans cette église' using errcode = 'unique_violation';
  end if;

  insert into public.emergency_replacements (
    community_id, church_id, role, outgoing_role_id, incoming_person_id, reason, requested_by, requested_at, effective_after
  ) values (
    v_church.community_id, p_church, p_role, v_outgoing.id, p_incoming_person, btrim(p_reason), btrim(p_requested_by),
    v_now, v_now + interval '72 hours'
  ) returning id into v_id;
  return v_id;
end;
$$;

-- Une demande en cours (ni appliquée, ni annulée), verrouillée
create function private.pending_emergency_replacement(p_request uuid)
returns public.emergency_replacements
language plpgsql
set search_path = ''
as $$
declare
  v_request public.emergency_replacements;
begin
  select e.* into v_request from public.emergency_replacements e where e.id = p_request for update;
  if v_request.id is null then
    raise exception 'Demande inconnue' using errcode = 'no_data_found';
  end if;
  if v_request.applied_at is not null or v_request.cancelled_at is not null then
    raise exception 'Cette demande est déjà appliquée ou annulée' using errcode = 'check_violation';
  end if;
  return v_request;
end;
$$;
revoke all on function private.pending_emergency_replacement(uuid) from public, anon, authenticated, service_role;

create function public.confirm_emergency_replacement(
  p_request uuid,
  p_contact uuid,
  p_channel text,
  p_confirmed_by text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.emergency_replacements := private.pending_emergency_replacement(p_request);
  v_contact_person uuid;
  v_outgoing_person uuid;
begin
  if v_request.confirmed_at is not null then
    raise exception 'Cette demande est déjà confirmée' using errcode = 'check_violation';
  end if;
  if lower(btrim(coalesce(p_confirmed_by, ''))) = lower(btrim(v_request.requested_by)) then
    raise exception 'Deux signatures : la confirmation vient d''un autre opérateur que la demande' using errcode = 'check_violation';
  end if;
  select m.person_id into v_contact_person from public.church_trusted_contacts t
  join public.memberships m on m.id = t.membership_id
  where t.id = p_contact and t.church_id = v_request.church_id and t.archived_at is null and m.archived_at is null;
  if v_contact_person is null then
    raise exception 'Ce n''est pas un contact de confiance actif de cette église' using errcode = 'no_data_found';
  end if;
  select m.person_id into v_outgoing_person from public.member_roles r
  join public.memberships m on m.id = r.membership_id where r.id = v_request.outgoing_role_id;
  if v_contact_person in (v_outgoing_person, v_request.incoming_person_id) then
    raise exception 'Le contact qui confirme n''est ni la personne remplacée ni celle qui reçoit le rôle'
      using errcode = 'check_violation';
  end if;

  update public.emergency_replacements
  set confirmed_contact_id = p_contact, confirmed_channel = p_channel, confirmed_by = btrim(p_confirmed_by),
      confirmed_at = now()
  where id = v_request.id;
end;
$$;

create function public.cancel_emergency_replacement(p_request uuid, p_cancelled_by text, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.emergency_replacements := private.pending_emergency_replacement(p_request);
begin
  update public.emergency_replacements
  set cancelled_by = btrim(p_cancelled_by), cancelled_at = now(), cancel_reason = btrim(p_reason)
  where id = v_request.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. L'application, après 72 heures et la confirmation
--    L'ancien rôle est archivé (la personne n'est plus joignable : le nouveau pasteur principal pourra lui redonner un
--    rôle plus tard). Le nouveau rôle est créé comme designate_first_principal_pastor. Rend le nouveau rôle et les
--    délégations sensibles données par l'ancien titulaire, à revoir.
-- ---------------------------------------------------------------------------
create function public.apply_emergency_replacement(p_request uuid, p_applied_by text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.emergency_replacements := private.pending_emergency_replacement(p_request);
  v_outgoing public.member_roles;
  v_outgoing_person uuid;
  v_membership uuid;
  v_role uuid;
  v_grants jsonb;
begin
  if v_request.confirmed_at is null then
    raise exception 'La demande n''est pas encore confirmée par un contact de confiance' using errcode = 'check_violation';
  end if;
  if now() < v_request.effective_after then
    raise exception 'Délai de 72 heures : applicable à partir de %', v_request.effective_after using errcode = 'check_violation';
  end if;
  select r.* into v_outgoing from public.member_roles r where r.id = v_request.outgoing_role_id for update;
  if v_outgoing.archived_at is not null or (v_request.role = 'principal_pastor' and not v_outgoing.is_lead) then
    raise exception 'Le rôle a changé depuis la demande : annulez-la et refaites-en une si besoin' using errcode = 'check_violation';
  end if;
  select m.person_id into v_outgoing_person from public.memberships m where m.id = v_outgoing.membership_id;

  -- L'ancien rôle, archivé (règle 5) ; is_lead retombe pour laisser la place au nouveau
  update public.member_roles set is_lead = false, archived_at = now() where id = v_outgoing.id;

  -- L'appartenance de la personne qui reçoit le rôle (créée si elle n'en a pas dans cette église)
  select m.id into v_membership from public.memberships m
  where m.person_id = v_request.incoming_person_id and m.church_id = v_request.church_id and m.archived_at is null;
  if v_membership is null then
    insert into public.memberships (community_id, church_id, person_id, status, is_home_church)
    values (v_request.community_id, v_request.church_id, v_request.incoming_person_id, 'member',
            not exists (select 1 from public.memberships m
                        where m.person_id = v_request.incoming_person_id and m.is_home_church and m.archived_at is null))
    returning id into v_membership;
  end if;

  if v_request.role = 'principal_pastor' then
    select r.id into v_role from public.member_roles r
    where r.membership_id = v_membership and r.role = 'pastor' and r.scope_type = 'church' and r.archived_at is null;
    if v_role is null then
      insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, is_lead)
      values (v_request.community_id, v_request.church_id, v_membership, 'pastor', 'church', true)
      returning id into v_role;
    else
      update public.member_roles set is_lead = true where id = v_role;
    end if;
  else
    insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, is_lead)
    values (v_request.community_id, v_request.church_id, v_membership, 'super_admin', 'church', false)
    returning id into v_role;
  end if;

  update public.emergency_replacements
  set applied_by = btrim(p_applied_by), applied_at = now(), new_role_id = v_role
  where id = v_request.id;

  -- Les délégations sensibles encore ouvertes, données par l'ancien titulaire : à revoir par le pasteur principal
  select coalesce(jsonb_agg(jsonb_build_object('grant_id', g.id, 'scope', g.scope, 'granted_at', g.granted_at,
                                               'expires_at', g.expires_at) order by g.granted_at), '[]'::jsonb)
  into v_grants
  from public.sensitive_access_grants g
  where g.church_id = v_request.church_id and g.granted_by = v_outgoing_person and g.revoked_at is null
    and (g.expires_at is null or g.expires_at > now());

  return jsonb_build_object('new_role_id', v_role, 'grants_to_review', v_grants);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. À qui écrire (le script envoie l'avis dès la demande, puis à l'application) : la personne remplacée, celle qui
--    reçoit le rôle, le pasteur principal et les super admins de l'église, et les contacts de confiance. Un courriel
--    par adresse.
-- ---------------------------------------------------------------------------
create function public.emergency_replacement_recipients(p_request uuid)
returns table (kind text, email text, first_name text)
language sql
stable
security definer
set search_path = ''
as $$
  with e as (select * from public.emergency_replacements where id = p_request),
  candidates as (
    select 1 as rank, 'outgoing' as kind, p.email, p.first_name
    from e join public.member_roles r on r.id = e.outgoing_role_id
    join public.memberships m on m.id = r.membership_id join public.persons p on p.id = m.person_id
    union all
    select 2, 'incoming', p.email, p.first_name
    from e join public.persons p on p.id = e.incoming_person_id
    union all
    select 3, 'leader', p.email, p.first_name
    from e join public.member_roles r on r.church_id = e.church_id and r.archived_at is null and r.scope_type = 'church'
      and (r.is_lead or r.role = 'super_admin')
    join public.memberships m on m.id = r.membership_id and m.archived_at is null
    join public.persons p on p.id = m.person_id
    union all
    select 4, 'trusted_contact', p.email, p.first_name
    from e join public.church_trusted_contacts t on t.church_id = e.church_id and t.archived_at is null
    join public.memberships m on m.id = t.membership_id and m.archived_at is null
    join public.persons p on p.id = m.person_id
  )
  select distinct on (c.email) c.kind, c.email, c.first_name
  from candidates c where c.email is not null
  order by c.email, c.rank;
$$;

-- ---------------------------------------------------------------------------
-- 7. Ce que voit l'opérateur Kaïro (script, action etat-urgence) : les contacts à appeler, avec leurs coordonnées, et
--    les demandes de l'église. Rien d'autre sur les personnes.
-- ---------------------------------------------------------------------------
create function public.emergency_overview(p_church uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'contacts', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'first_name', p.first_name, 'last_name', p.last_name,
                                          'phone', p.phone, 'email', p.email, 'note', t.note) order by p.last_name, p.first_name)
      from public.church_trusted_contacts t
      join public.memberships m on m.id = t.membership_id and m.archived_at is null
      join public.persons p on p.id = m.person_id
      where t.church_id = p_church and t.archived_at is null), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id, 'role', e.role,
        'outgoing', po.first_name || ' ' || po.last_name, 'incoming', pi.first_name || ' ' || pi.last_name,
        'reason', e.reason, 'requested_by', e.requested_by, 'requested_at', e.requested_at,
        'effective_after', e.effective_after, 'confirmed_by', e.confirmed_by, 'confirmed_at', e.confirmed_at,
        'applied_at', e.applied_at, 'cancelled_at', e.cancelled_at) order by e.requested_at desc)
      from public.emergency_replacements e
      join public.member_roles r on r.id = e.outgoing_role_id
      join public.memberships m on m.id = r.membership_id
      join public.persons po on po.id = m.person_id
      join public.persons pi on pi.id = e.incoming_person_id
      where e.church_id = p_church), '[]'::jsonb));
$$;

-- Une demande, résumée pour les avis du script : son rôle, les noms des deux personnes et ses dates
create function public.emergency_request_summary(p_request uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id, 'church_id', e.church_id, 'role', e.role,
    'outgoing', po.first_name || ' ' || po.last_name, 'incoming', pi.first_name || ' ' || pi.last_name,
    'requested_by', e.requested_by, 'effective_after', e.effective_after, 'confirmed_at', e.confirmed_at,
    'applied_at', e.applied_at, 'cancelled_at', e.cancelled_at)
  from public.emergency_replacements e
  join public.member_roles r on r.id = e.outgoing_role_id
  join public.memberships m on m.id = r.membership_id
  join public.persons po on po.id = m.person_id
  join public.persons pi on pi.id = e.incoming_person_id
  where e.id = p_request;
$$;

-- ---------------------------------------------------------------------------
-- 8. Droits : la clé secrète seulement
-- ---------------------------------------------------------------------------
revoke all on function public.add_trusted_contact(uuid, uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.archive_trusted_contact(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.request_emergency_replacement(uuid, text, uuid, uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.confirm_emergency_replacement(uuid, uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.cancel_emergency_replacement(uuid, text, text) from public, anon, authenticated, service_role;
revoke all on function public.apply_emergency_replacement(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.emergency_replacement_recipients(uuid) from public, anon, authenticated, service_role;
revoke all on function public.emergency_overview(uuid) from public, anon, authenticated, service_role;
revoke all on function public.emergency_request_summary(uuid) from public, anon, authenticated, service_role;

grant execute on function public.add_trusted_contact(uuid, uuid, text, text) to service_role;
grant execute on function public.archive_trusted_contact(uuid, text) to service_role;
grant execute on function public.request_emergency_replacement(uuid, text, uuid, uuid, text, text) to service_role;
grant execute on function public.confirm_emergency_replacement(uuid, uuid, text, text) to service_role;
grant execute on function public.cancel_emergency_replacement(uuid, text, text) to service_role;
grant execute on function public.apply_emergency_replacement(uuid, text) to service_role;
grant execute on function public.emergency_replacement_recipients(uuid) to service_role;
grant execute on function public.emergency_overview(uuid) to service_role;
grant execute on function public.emergency_request_summary(uuid) to service_role;
