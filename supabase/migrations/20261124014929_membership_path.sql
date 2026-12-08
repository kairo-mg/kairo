-- V05-08, V05-09 · Le parcours vers « membre » (cahier 4.18, planche « statuts » et « fiche-admin »).
--
-- Les étapes possibles sont un catalogue fermé (les quatre de la planche) ; l'église choisit celles qui sont EXIGÉES
-- (church_settings.membership_requirements, déjà présent depuis la 0.1.0 : une liste de clés). Elles sont « à valider
-- avec le pasteur » (cahier 14.1) : la liste est réglable, jamais figée dans le code.
--   integration : parcours d'intégration suivi        baptism : baptême
--   commitment  : engagement d'adhésion signé         tribe   : membre d'une tribu (calculé, jamais coché à la main)
--
--   set_membership_requirements(église, clés) : super admin ou pasteur principal (aal2), comme les autres réglages.
--   membership_steps : les étapes franchies par une personne (qui l'a noté, quand). Décocher archive la ligne.
--   record_membership_step(appartenance, étape, franchie) : le pasteur, ou le responsable de la tribu de la personne.
--   membership_path(appartenance) : chaque étape exigée et si elle est franchie (pour la fiche).
--   officialize_member(appartenance) : « assemblée » -> « membre », par le PASTEUR PRINCIPAL seulement (aal2), refusé
--     côté serveur si une étape exigée manque. Journalisé : historique des statuts (motif « officialisation ») et audit.
--   membership_status_counts(église) : le nombre de personnes par statut (pasteur, super admin) ; aucun nom.
-- Règle 12 : jamais modifiée une fois fusionnée.

create function public.membership_step_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$ select array['integration', 'baptism', 'commitment', 'tribe'] $$;
revoke all on function public.membership_step_keys() from public, anon, authenticated, service_role;
grant execute on function public.membership_step_keys() to authenticated;

-- Les réglages existants n'ont que des clés connues (la contrainte arrive avec le catalogue)
update public.church_settings set membership_requirements = '[]'::jsonb
where not (
  select coalesce(bool_and(v in ('integration', 'baptism', 'commitment', 'tribe')), true)
  from jsonb_array_elements_text(membership_requirements) as v
);

create function public.is_known_requirements(p_value jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_value) = 'array' and coalesce((
    select bool_and(jsonb_typeof(e) = 'string' and e #>> '{}' = any (public.membership_step_keys()))
    from jsonb_array_elements(p_value) as e
  ), true);
$$;
alter table public.church_settings add constraint church_settings_membership_requirements_known
  check (public.is_known_requirements(membership_requirements));

-- ---------------------------------------------------------------------------
-- 1. Les étapes franchies
-- ---------------------------------------------------------------------------
create table public.membership_steps (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  membership_id uuid not null,
  step_key text not null check (step_key in ('integration', 'baptism', 'commitment')),
  completed_on date not null default current_date,
  recorded_by_person_id uuid,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id, membership_id)
    references public.memberships (community_id, church_id, id) on delete restrict,
  foreign key (community_id, recorded_by_person_id) references public.persons (community_id, id) on delete restrict
);
create unique index membership_steps_one_active_idx on public.membership_steps (membership_id, step_key)
  where archived_at is null;
create index membership_steps_church_idx on public.membership_steps (church_id);
create index membership_steps_community_idx on public.membership_steps (community_id);
create index membership_steps_recorded_by_idx on public.membership_steps (recorded_by_person_id);

alter table public.membership_steps enable row level security;
-- Comme l'historique des statuts : la personne, le parent, et in_scope (pas l'accueil, décision 25)
create policy membership_steps_select on public.membership_steps
  for select to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.id = membership_id
        and (m.person_id = (select public.current_person_id(m.community_id))
             or public.is_household_responsible_for(m.person_id))
    )
    or public.in_scope(membership_id)
  );
revoke all on public.membership_steps from public, anon, authenticated, service_role;
grant select on public.membership_steps to authenticated;
create trigger audit after insert or update or delete on public.membership_steps
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 2. Les fonctions
-- ---------------------------------------------------------------------------
create function public.set_membership_requirements(p_church uuid, p_keys text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.has_role(p_church, array['super_admin']::public.app_role[]) or public.is_principal_pastor(p_church)) then
    raise exception 'Seuls le super admin et le pasteur principal modifient les étapes' using errcode = 'insufficient_privilege';
  end if;
  update public.church_settings
  set membership_requirements = coalesce((
    select jsonb_agg(k order by array_position(public.membership_step_keys(), k))
    from (select distinct unnest(p_keys) as k) as cles
  ), '[]'::jsonb)
  where church_id = p_church;
  if not found then
    raise exception 'Réglages introuvables' using errcode = 'no_data_found';
  end if;
end;
$$;

-- Qui note une étape : le pasteur de l'église, ou le responsable de la tribu de la personne (aal2, via has_role)
create function public.can_record_membership_step(p_membership uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.id = p_membership and m.archived_at is null
      and (public.has_role(m.church_id, array['pastor']::public.app_role[]) or public.pastoral_in_tribe(m.id))
  );
$$;

create function public.record_membership_step(p_membership uuid, p_step text, p_done boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
begin
  if not public.can_record_membership_step(p_membership) then
    raise exception 'Réservé au pasteur et au responsable de la tribu' using errcode = 'insufficient_privilege';
  end if;
  if p_step is null or p_step not in ('integration', 'baptism', 'commitment') then
    raise exception 'Étape inconnue (la tribu se constate, elle ne se coche pas)' using errcode = 'check_violation';
  end if;
  select * into v_membership from public.memberships where id = p_membership;
  if p_done then
    insert into public.membership_steps (community_id, church_id, membership_id, step_key, recorded_by_person_id)
    values (v_membership.community_id, v_membership.church_id, v_membership.id, p_step,
            public.current_person_id(v_membership.community_id))
    on conflict (membership_id, step_key) where archived_at is null do nothing;
  else
    update public.membership_steps set archived_at = now()
    where membership_id = p_membership and step_key = p_step and archived_at is null;
  end if;
end;
$$;

-- Chaque étape exigée, et si elle est franchie. Lisible par qui lit l'appartenance (RLS des tables lues ici : non,
-- la fonction est SECURITY DEFINER, donc elle vérifie elle-même le droit de lecture).
create function public.membership_path(p_membership uuid)
returns table (step_key text, required boolean, done boolean, completed_on date)
language sql
stable
security definer
set search_path = ''
as $$
  with cible as (
    select m.* from public.memberships m
    where m.id = p_membership
      and (public.in_scope(m.id) or m.person_id = public.current_person_id(m.community_id))
  ),
  exigees as (
    select e #>> '{}' as step_key
    from cible c
    join public.church_settings s on s.church_id = c.church_id,
    jsonb_array_elements(s.membership_requirements) as e
  )
  select k.key,
         k.key in (select step_key from exigees),
         case
           when k.key = 'tribe' then exists (
             select 1 from public.group_members g join public.tribes t on t.id = g.group_id and t.archived_at is null
             where g.membership_id = c.id and g.group_type = 'tribe' and g.status = 'active')
           else exists (
             select 1 from public.membership_steps st
             where st.membership_id = c.id and st.step_key = k.key and st.archived_at is null)
         end,
         (select st.completed_on from public.membership_steps st
          where st.membership_id = c.id and st.step_key = k.key and st.archived_at is null)
  from cible c
  cross join unnest(public.membership_step_keys()) with ordinality as k(key, ordre)
  order by k.ordre;
$$;

create function public.officialize_member(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
begin
  select * into v_membership from public.memberships where id = p_membership and archived_at is null;
  if v_membership.id is null or not public.is_principal_pastor(v_membership.church_id) then
    -- Même réponse qu'il s'agisse d'une fiche introuvable ou d'un droit manquant
    raise exception 'Seul le pasteur principal officialise un membre' using errcode = 'insufficient_privilege';
  end if;
  if v_membership.status <> 'assembly' then
    raise exception 'Seule une personne de l''assemblée devient membre' using errcode = 'check_violation';
  end if;
  if exists (select 1 from public.membership_path(p_membership) p where p.required and not p.done) then
    raise exception 'Une étape exigée n''est pas franchie' using errcode = 'check_violation';
  end if;
  perform set_config('kairo.status_reason', 'officialisation', true);
  update public.memberships set status = 'member' where id = p_membership;
  perform set_config('kairo.status_reason', '', true);
end;
$$;

create function public.membership_status_counts(p_church uuid)
returns table (status public.membership_status, total integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.status, count(*)::integer
  from public.memberships m
  where m.church_id = p_church and m.archived_at is null
    and public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[])
  group by m.status;
$$;

revoke all on function public.is_known_requirements(jsonb), public.set_membership_requirements(uuid, text[]),
  public.can_record_membership_step(uuid), public.record_membership_step(uuid, text, boolean),
  public.membership_path(uuid), public.officialize_member(uuid), public.membership_status_counts(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_known_requirements(jsonb) to authenticated, service_role;
grant execute on function public.set_membership_requirements(uuid, text[]), public.can_record_membership_step(uuid),
  public.record_membership_step(uuid, text, boolean), public.membership_path(uuid), public.officialize_member(uuid),
  public.membership_status_counts(uuid)
  to authenticated;
