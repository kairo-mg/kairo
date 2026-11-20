-- V03-05 · Foyers et enfants (cahier 4.14). Un enfant est une personne SANS compte (user_id nul), avec une appartenance
-- « child », rattachée au foyer du parent qui l'inscrit. Sous l'âge d'autonomie de l'église (church_settings.
-- youth_autonomy_age, 14 ans par défaut), le consentement du parent est OBLIGATOIRE : il est enregistré sur
-- l'appartenance de l'enfant (version, date, et l'identité du parent : consent_by_person_id) et sur son lien au foyer.
--
--   households        : le foyer d'une personne responsable, dans une église (un seul foyer actif par responsable).
--   household_members : qui fait partie du foyer (« responsible » ou « child »).
--   register_newcomer : remplacée. Elle inscrit le parent ET ses enfants en UNE transaction (tout ou rien), et lit
--                       l'âge d'autonomie dans les réglages de l'église au lieu de 14 en dur.
-- Lecture : le parent (son foyer, la fiche et l'appartenance de ses enfants) ; l'accueil, le pasteur et le super admin
-- de l'église (ils pointent un foyer entier en 0.4.0). Aucune écriture directe : les fonctions seulement (clé secrète
-- à l'inscription ; l'ajout d'un enfant depuis « Moi » arrive en 0.6.0). Règle 12 : jamais modifiée une fois fusionnée.

-- ---------------------------------------------------------------------------
-- 1. Les tables
-- ---------------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  responsible_person_id uuid not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, responsible_person_id) references public.persons (community_id, id) on delete restrict,
  unique (community_id, church_id, id)
);
create unique index households_one_per_responsible_idx on public.households (church_id, responsible_person_id)
  where archived_at is null;
create index households_community_id_idx on public.households (community_id);
create index households_responsible_idx on public.households (responsible_person_id);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  household_id uuid not null,
  person_id uuid not null,
  relation text not null check (relation in ('responsible', 'child')),
  -- Le consentement du parent pour un enfant : toujours présent pour un enfant
  parental_consent_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id, household_id)
    references public.households (community_id, church_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict,
  check (relation <> 'child' or parental_consent_at is not null)
);
create unique index household_members_one_active_idx on public.household_members (household_id, person_id)
  where archived_at is null;
create index household_members_person_idx on public.household_members (person_id);
create index household_members_church_id_idx on public.household_members (church_id);
create index household_members_community_id_idx on public.household_members (community_id);

-- L'identité du parent qui a consenti pour un enfant (nulle pour un adulte, qui consent pour lui-même)
alter table public.memberships add column consent_by_person_id uuid;
alter table public.memberships add constraint memberships_consent_by_fkey
  foreign key (community_id, consent_by_person_id) references public.persons (community_id, id) on delete restrict;
create index memberships_consent_by_idx on public.memberships (consent_by_person_id);

-- ---------------------------------------------------------------------------
-- 2. Lecture (RLS)
-- ---------------------------------------------------------------------------
alter table public.households enable row level security;
alter table public.household_members enable row level security;

-- La personne connectée est-elle le responsable d'un foyer ACTIF où cette personne est active ?
create function public.is_household_responsible_for(p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members hm
    join public.households h on h.id = hm.household_id
    where hm.person_id = p_person and hm.archived_at is null and h.archived_at is null
      and h.responsible_person_id = public.current_person_id(h.community_id)
  );
$$;

-- Peut-on lire ce foyer ? Son responsable ; l'accueil, le pasteur, le super admin de son église (aal2, via has_role)
create function public.can_read_household(p_household uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.households h
    where h.id = p_household
      and (
        h.responsible_person_id = public.current_person_id(h.community_id)
        or public.has_role(h.church_id, array['pastor', 'super_admin', 'welcome']::public.app_role[])
      )
  );
$$;

revoke all on function public.is_household_responsible_for(uuid) from public, anon, authenticated, service_role;
revoke all on function public.can_read_household(uuid) from public, anon, authenticated, service_role;
grant execute on function public.is_household_responsible_for(uuid) to authenticated;
grant execute on function public.can_read_household(uuid) to authenticated;

create policy households_select on public.households
  for select to authenticated using (public.can_read_household(id));
create policy household_members_select on public.household_members
  for select to authenticated using (public.can_read_household(household_id));

-- Le parent lit la fiche et l'appartenance de SES enfants (ils n'ont pas de compte)
create policy persons_select_household_child on public.persons
  for select to authenticated using (public.is_household_responsible_for(id));
create policy memberships_select_household_child on public.memberships
  for select to authenticated using (public.is_household_responsible_for(person_id));

-- Règle 1 : GRANT explicite, lecture seulement ; aucune écriture directe
grant select on public.households, public.household_members to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.households, public.household_members from anon, authenticated;

create trigger audit after insert or update or delete on public.households
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.household_members
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 3. L'inscription, avec les enfants (remplace la version du lot 5)
-- ---------------------------------------------------------------------------
drop function public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text);

create function public.register_newcomer(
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
  p_children jsonb default '[]'::jsonb
)
returns uuid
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
    return null;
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
    end loop;
  end if;

  return v_membership;
end;
$$;

revoke all on function public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text, jsonb)
  to service_role;
