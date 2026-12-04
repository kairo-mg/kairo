-- Décision 36 · Le QR IMPRIMÉ de l'église (affiche, bulletin, site), en plus du QR tournant de l'écran.
--
-- Un code FIXE peut être photographié et partagé : il n'ouvre donc jamais de compte ni de présence (décision 19).
--   - Il ouvre une page publique : le nom de l'église, sa ville, et les cultes et programmes ouverts à TOUTE l'église
--     (en cours ou à venir), jamais ceux d'une tribu ou d'un département, jamais un nom de fidèle.
--   - Il permet une DEMANDE d'inscription : rien n'est créé dans les fiches avant la validation de l'accueil
--     (registration_requests). Validée : la fiche est créée ; avec un courriel, son compte aussi (par le serveur).
--     Sans courriel : la fiche attend la personne, qui la retrouve au prochain scan du QR tournant avec son numéro
--     (claim_phone_person), sans doublon.
--   - L'église peut le RÉGÉNÉRER : l'ancien code ne mène plus nulle part.

-- ---------------------------------------------------------------------------
-- 1. Le code à imprimer : un par église à la fois, régénérable, journalisé
-- ---------------------------------------------------------------------------
create table public.church_public_codes (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  -- Aléatoire, 22 caractères (128 bits) : impossible à deviner, court pour un QR lisible de loin
  code text not null unique check (code ~ '^[A-Za-z0-9_-]{22}$'),
  created_by_person_id uuid not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  foreign key (community_id, church_id) references kairo.churches(community_id, id),
  foreign key (community_id, created_by_person_id) references public.persons(community_id, id)
);
create unique index church_public_codes_active_idx on public.church_public_codes(church_id) where revoked_at is null;
create index church_public_codes_community_idx on public.church_public_codes(community_id);
create index church_public_codes_creator_idx on public.church_public_codes(created_by_person_id);
alter table public.church_public_codes enable row level security;
revoke all on public.church_public_codes from anon, authenticated;
grant select on public.church_public_codes to authenticated;
create policy church_public_codes_select_staff on public.church_public_codes for select to authenticated
  using (public.has_role(church_id, array['welcome', 'pastor', 'super_admin']::public.app_role[]));
create trigger audit after insert or update or delete on public.church_public_codes
  for each row execute function public.audit_trigger();

-- Créer ou régénérer : le pasteur et le super admin, avec une session active (aal2). Le code vient du serveur.
create function public.rotate_church_public_code(p_church uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_community uuid;
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select community_id into v_community from kairo.churches where id = p_church and archived_at is null for update;
  if v_community is null then
    raise exception 'Église indisponible' using errcode = '42501';
  end if;
  update public.church_public_codes set revoked_at = now() where church_id = p_church and revoked_at is null;
  insert into public.church_public_codes (community_id, church_id, code, created_by_person_id)
  values (v_community, p_church, p_code, public.current_person_id(v_community));
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. La page publique du code : l'église (nom, ville, fuseau) et ses programmes ouverts à toute l'église
--    Ouvertes au navigateur sans session : la réponse est la même qu'un code soit faux, révoqué ou d'une autre
--    communauté (aucune ligne).
-- ---------------------------------------------------------------------------
create function public.church_public_page(p_community uuid, p_code text)
returns table (church_id uuid, slug text, name text, city text, timezone text, agenda boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.slug, c.name, c.city, c.timezone,
    public.has_module(c.id, 'agenda') or public.has_module(c.id, 'presences')
  from public.church_public_codes k
  join kairo.churches c on c.id = k.church_id and c.community_id = k.community_id
  where k.community_id = p_community and k.code = p_code and k.revoked_at is null and c.archived_at is null;
$$;

create function public.church_public_services(p_community uuid, p_code text)
returns table (title text, starts_at timestamptz, ends_at timestamptz, location text)
language sql stable security definer set search_path = '' as $$
  select s.title, s.starts_at, s.ends_at, s.location
  from public.church_public_codes k
  join kairo.churches c on c.id = k.church_id and c.archived_at is null
  join public.services s on s.church_id = k.church_id
  where k.community_id = p_community and k.code = p_code and k.revoked_at is null
    and (public.has_module(k.church_id, 'agenda') or public.has_module(k.church_id, 'presences'))
    and s.audience = 'church' and s.archived_at is null
    and s.ends_at > now() and s.starts_at < now() + interval '35 days'
  order by s.starts_at
  limit 6;
$$;

-- ---------------------------------------------------------------------------
-- 3. Les demandes d'inscription : aucune fiche avant la validation de l'accueil
-- ---------------------------------------------------------------------------
create table public.registration_requests (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  code_id uuid not null references public.church_public_codes(id),
  first_name text not null check (length(btrim(first_name)) between 1 and 80),
  last_name text not null check (length(btrim(last_name)) between 1 and 80),
  sex text check (sex in ('female', 'male')),
  birth_date date,
  email text check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254),
  phone text check (length(phone) <= 40),
  heard_from text check (heard_from in ('friend', 'family', 'social', 'passing_by', 'event', 'other')),
  status public.membership_status not null check (status in ('newcomer', 'visitor')),
  consent_version text not null check (consent_version = 'v1'),
  children jsonb not null default '[]'::jsonb check (jsonb_typeof(children) = 'array' and jsonb_array_length(children) <= 10),
  created_at timestamptz not null default now(),
  decision text check (decision in ('approved', 'refused')),
  decided_at timestamptz,
  decided_by_person_id uuid,
  membership_id uuid,
  check (email is not null or phone is not null),
  check ((decision is null) = (decided_at is null)),
  foreign key (community_id, church_id) references kairo.churches(community_id, id),
  foreign key (community_id, decided_by_person_id) references public.persons(community_id, id),
  foreign key (community_id, church_id, membership_id) references public.memberships(community_id, church_id, id)
);
create index registration_requests_church_idx on public.registration_requests(church_id, created_at);
create index registration_requests_community_idx on public.registration_requests(community_id);
create index registration_requests_code_idx on public.registration_requests(code_id);
create index registration_requests_decider_idx on public.registration_requests(decided_by_person_id);
create index registration_requests_membership_idx on public.registration_requests(membership_id);
alter table public.registration_requests enable row level security;
revoke all on public.registration_requests from anon, authenticated;
grant select on public.registration_requests to authenticated;
create policy registration_requests_select_staff on public.registration_requests for select to authenticated
  using (public.has_role(church_id, array['welcome', 'pastor', 'super_admin']::public.app_role[]));
-- Des renseignements personnels : le journal n'écrit que les noms des colonnes changées
create trigger audit after insert or update or delete on public.registration_requests
  for each row execute function public.audit_trigger('masque');

-- Déposer une demande : le serveur seulement (clé secrète), après Zod. Le code doit être actif. Une demande en
-- attente avec le même courriel ou le même téléphone est REMPLACÉE (pas de doublon) ; 100 demandes au plus par jour
-- et par église (un code affiché publiquement ne doit pas remplir la liste de l'accueil).
create function public.submit_registration_request(
  p_community uuid, p_code text, p_first_name text, p_last_name text, p_sex text, p_email text, p_phone text,
  p_birth_date date, p_heard_from text, p_status public.membership_status, p_consent_version text,
  p_children jsonb default '[]'::jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_code public.church_public_codes;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_id uuid;
begin
  select k.* into v_code from public.church_public_codes k join kairo.churches c on c.id = k.church_id
  where k.community_id = p_community and k.code = p_code and k.revoked_at is null and c.archived_at is null;
  if v_code.id is null then
    raise exception 'Code invalide' using errcode = '42501';
  end if;
  -- Sérialise les demandes d'une église (doublons, limite du jour)
  perform 1 from kairo.churches where id = v_code.church_id for update;
  if (select count(*) from public.registration_requests r
      where r.church_id = v_code.church_id and r.created_at > now() - interval '1 day') >= 100 then
    raise exception 'Trop de demandes aujourd''hui' using errcode = '54000';
  end if;
  select r.id into v_id from public.registration_requests r
  where r.church_id = v_code.church_id and r.decision is null
    and ((v_email is not null and r.email = v_email) or (v_phone is not null and r.phone = v_phone))
  order by r.created_at limit 1;
  if v_id is not null then
    update public.registration_requests set code_id = v_code.id, first_name = btrim(p_first_name),
      last_name = btrim(p_last_name), sex = p_sex, birth_date = p_birth_date, email = v_email, phone = v_phone,
      heard_from = p_heard_from, status = p_status, consent_version = p_consent_version,
      children = coalesce(p_children, '[]'::jsonb), created_at = now()
    where id = v_id;
    return v_id;
  end if;
  insert into public.registration_requests (community_id, church_id, code_id, first_name, last_name, sex,
    birth_date, email, phone, heard_from, status, consent_version, children)
  values (v_code.community_id, v_code.church_id, v_code.id, btrim(p_first_name), btrim(p_last_name), p_sex,
    p_birth_date, v_email, v_phone, p_heard_from, p_status, p_consent_version, coalesce(p_children, '[]'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

-- Valider ou refuser : l'accueil, le pasteur, le super admin, avec une session active. Validée : la fiche est créée
-- par le MÊME chemin qu'une inscription (register_newcomer : courriel déjà connu = aucune fiche de plus, « deja »).
create function public.review_registration_request(p_request uuid, p_approve boolean)
returns table (membership_id uuid, email text, deja boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_r public.registration_requests;
  v_membership uuid;
begin
  select * into v_r from public.registration_requests where id = p_request for update;
  if v_r.id is null or not public.my_session_is_active()
    or not public.has_role(v_r.church_id, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if v_r.decision is not null then
    raise exception 'Demande déjà traitée' using errcode = '23514';
  end if;
  if not p_approve then
    update public.registration_requests set decision = 'refused', decided_at = now(),
      decided_by_person_id = public.current_person_id(v_r.community_id) where id = p_request;
    return query select null::uuid, null::text, false;
    return;
  end if;
  v_membership := public.register_newcomer(v_r.church_id, null, v_r.first_name, v_r.last_name, v_r.sex,
    v_r.email, v_r.phone, v_r.birth_date, v_r.heard_from, v_r.status, v_r.consent_version, v_r.children);
  update public.registration_requests set decision = 'approved', decided_at = now(),
    decided_by_person_id = public.current_person_id(v_r.community_id), membership_id = v_membership
  where id = p_request;
  return query select v_membership, v_r.email, v_membership is null;
end;
$$;

-- Après la validation d'une demande AVEC courriel : le serveur relie le compte (créé ou retrouvé) à la fiche créée.
-- Mêmes garde-fous que les invitations (attach_invited_user) : le compte porte ce courriel, une identité existante de la
-- communauté n'est jamais remplacée.
create function public.attach_requested_user(p_community uuid, p_request uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_r public.registration_requests;
begin
  select * into v_r from public.registration_requests where id = p_request and community_id = p_community
    and decision = 'approved' and membership_id is not null for update;
  if v_r.id is null or v_r.email is null
    or not exists (select 1 from auth.users where id = p_user and lower(email) = v_r.email) then
    raise exception 'Activation refusée' using errcode = '42501';
  end if;
  update public.persons p set user_id = p_user from public.memberships m
  where m.id = v_r.membership_id and p.id = m.person_id and p.user_id is null
    and not exists (select 1 from public.persons o where o.community_id = p_community and o.user_id = p_user);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Sans courriel : au prochain scan du QR TOURNANT (sur place), la personne retrouve SA fiche par son numéro au lieu
--    d'en créer une deuxième. Une fiche de cette église, sans compte, non anonymisée, au même numéro (normalisé selon
--    le pays de l'église) reçoit le compte qui vient d'être créé pour ce numéro. Clé secrète seulement.
--    Risque accepté (Melki, 4 déc. 2026) : quelqu'un sur place qui tape ce numéro prendrait cette fiche.
-- ---------------------------------------------------------------------------
create function public.claim_phone_person(p_church uuid, p_phone text, p_user uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_country text;
  v_community uuid;
  v_phone text;
  v_membership uuid;
  v_person uuid;
begin
  select c.country, c.community_id into v_country, v_community from kairo.churches c
  where c.id = p_church and c.archived_at is null;
  v_phone := public.normalize_phone(p_phone, v_country);
  if v_phone is null or not exists (select 1 from auth.users u where u.id = p_user and u.phone = v_phone)
    or exists (select 1 from public.persons o where o.community_id = v_community and o.user_id = p_user) then
    return null;
  end if;
  select m.id, p.id into v_membership, v_person
  from public.memberships m join public.persons p on p.id = m.person_id
  where m.church_id = p_church and m.archived_at is null and p.user_id is null and p.anonymized_at is null
    and public.normalize_phone(p.phone, v_country) = v_phone
  order by m.created_at
  limit 1
  for update of p;
  if v_person is null then
    return null;
  end if;
  update public.persons set user_id = p_user where id = v_person;
  return v_membership;
end;
$$;

revoke all on function public.rotate_church_public_code(uuid, text), public.church_public_page(uuid, text),
  public.church_public_services(uuid, text),
  public.submit_registration_request(uuid, text, text, text, text, text, text, date, text, public.membership_status, text, jsonb),
  public.review_registration_request(uuid, boolean), public.attach_requested_user(uuid, uuid, uuid),
  public.claim_phone_person(uuid, text, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.rotate_church_public_code(uuid, text), public.review_registration_request(uuid, boolean)
  to authenticated;
grant execute on function public.church_public_page(uuid, text), public.church_public_services(uuid, text)
  to anon, authenticated;
grant execute on function
  public.submit_registration_request(uuid, text, text, text, text, text, text, date, text, public.membership_status, text, jsonb),
  public.attach_requested_user(uuid, uuid, uuid), public.claim_phone_person(uuid, text, uuid)
  to service_role;
