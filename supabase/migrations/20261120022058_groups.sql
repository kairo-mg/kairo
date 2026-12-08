-- V03-10 · Tribus et départements (cahier 4.3), et les adhésions à ces groupes.
--
--   tribes, departments : les groupes d'une église. « Supprimer » = archiver (cahier 4.3, règle 5) : le groupe disparaît
--                         des listes, son historique reste.
--   group_members       : qui est dans quel groupe ; une personne est dans UNE tribu au plus, et dans plusieurs
--                         départements. Statut pending (demande, V03-11), active, left.
--
-- Qui fait quoi :
--   - lire les groupes : toute personne qui a une appartenance active dans l'église (leurs noms ne sont pas sensibles) ;
--   - créer, renommer, archiver : le super admin ou le pasteur principal (create_group, rename_group, archive_group) ;
--     un groupe qui a encore un responsable ne s'archive pas : le retirer d'abord (un responsable de tribu ne se retire
--     que par le pasteur principal, V02-14) ;
--   - lire les adhésions : la personne (les siennes), le pasteur, le super admin, l'accueil ; un responsable de tribu ou
--     de département, celles de SON groupe ;
--   - les écrire : par les fonctions de V03-11 (demandes) et V03-12 (assignation de la tribu), plus tard.
-- in_scope couvre maintenant la tribu : un responsable de tribu voit les fiches de SA tribu (critère venu de V02-05).
-- Le périmètre d'un rôle (member_roles.scope_id) doit désigner un groupe de la même église, non archivé.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. Les groupes
-- ---------------------------------------------------------------------------
create table public.tribes (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text check (description is null or length(description) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  unique (community_id, church_id, id)
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 80),
  description text check (description is null or length(description) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  unique (community_id, church_id, id)
);

-- Deux groupes actifs du même nom dans une église : non (majuscules ignorées)
create unique index tribes_active_name_idx on public.tribes (church_id, lower(btrim(name))) where archived_at is null;
create unique index departments_active_name_idx on public.departments (church_id, lower(btrim(name))) where archived_at is null;
create index tribes_community_id_idx on public.tribes (community_id);
create index departments_community_id_idx on public.departments (community_id);

-- ---------------------------------------------------------------------------
-- 2. Les adhésions
-- ---------------------------------------------------------------------------
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  membership_id uuid not null,
  group_type text not null check (group_type in ('tribe', 'department')),
  group_id uuid not null,
  status text not null default 'active' check (status in ('pending', 'active', 'left')),
  requested_at timestamptz not null default now(),
  decided_by_person_id uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id, membership_id)
    references public.memberships (community_id, church_id, id) on delete restrict,
  foreign key (community_id, decided_by_person_id) references public.persons (community_id, id) on delete restrict
);

-- Une seule tribu active par personne (par appartenance) ; une seule ligne en cours par groupe et par personne
create unique index group_members_one_tribe_idx on public.group_members (membership_id)
  where group_type = 'tribe' and status = 'active';
create unique index group_members_one_open_idx on public.group_members (membership_id, group_type, group_id)
  where status in ('pending', 'active');
create index group_members_group_idx on public.group_members (group_type, group_id);
create index group_members_church_id_idx on public.group_members (church_id);
create index group_members_community_id_idx on public.group_members (community_id);

-- Le groupe désigné existe dans la MÊME église (une clé étrangère ne peut pas viser deux tables)
-- SECURITY DEFINER : la vérification lit tous les groupes de l'église, pas seulement ceux que la personne voit
create function public.check_group_reference()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text;
  v_id uuid;
begin
  if tg_table_name = 'group_members' then
    v_type := new.group_type;
    v_id := new.group_id;
  else
    -- member_roles : le périmètre d'un rôle de tribu ou de département
    if new.scope_type = 'church' then
      return new;
    end if;
    v_type := new.scope_type;
    v_id := new.scope_id;
  end if;
  -- Pas de groupe désigné : la contrainte de la table répond (un périmètre de tribu sans tribu, par exemple)
  if v_id is null then
    return new;
  end if;
  if v_type = 'tribe' and not exists (
    select 1 from public.tribes t where t.id = v_id and t.church_id = new.church_id and t.archived_at is null
  ) then
    raise exception 'Tribu inconnue, archivée ou d''une autre église' using errcode = 'foreign_key_violation';
  end if;
  if v_type = 'department' and not exists (
    select 1 from public.departments d where d.id = v_id and d.church_id = new.church_id and d.archived_at is null
  ) then
    raise exception 'Département inconnu, archivé ou d''une autre église' using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;
revoke all on function public.check_group_reference() from public, anon, authenticated, service_role;

create trigger check_group_reference before insert or update of group_type, group_id, church_id
  on public.group_members for each row execute function public.check_group_reference();
create trigger check_group_reference before insert or update of scope_type, scope_id, church_id
  on public.member_roles for each row execute function public.check_group_reference();

-- ---------------------------------------------------------------------------
-- 3. Lecture (RLS) et droits explicites (règle 1)
-- ---------------------------------------------------------------------------
-- Suis-je membre actif de cette église ? (pour lire ses groupes ; aucune aal exigée : un fidèle se connecte par code)
create function public.is_church_member(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    join public.persons p on p.id = m.person_id
    where p.user_id = (select auth.uid()) and m.church_id = p_church and m.archived_at is null
  );
$$;
revoke all on function public.is_church_member(uuid) from public, anon, authenticated, service_role;
grant execute on function public.is_church_member(uuid) to authenticated;

alter table public.tribes enable row level security;
alter table public.departments enable row level security;
alter table public.group_members enable row level security;

create policy tribes_select_members on public.tribes
  for select to authenticated using ((select public.is_church_member(church_id)));
create policy departments_select_members on public.departments
  for select to authenticated using ((select public.is_church_member(church_id)));

create policy group_members_select_self on public.group_members
  for select to authenticated
  using (exists (
    select 1 from public.memberships m
    where m.id = membership_id and m.person_id = (select public.current_person_id(m.community_id))
  ));
create policy group_members_select_staff on public.group_members
  for select to authenticated
  using (public.has_role(church_id, array['pastor', 'super_admin', 'welcome']::public.app_role[]));
create policy group_members_select_leader on public.group_members
  for select to authenticated
  using (
    (group_type = 'tribe' and public.has_role(church_id, array['tribe_leader']::public.app_role[], group_id))
    or (group_type = 'department' and public.has_role(church_id, array['dept_leader']::public.app_role[], group_id))
  );

grant select on public.tribes, public.departments, public.group_members to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.tribes, public.departments, public.group_members from authenticated;
revoke all on public.tribes, public.departments, public.group_members from anon;

create trigger audit after insert or update or delete on public.tribes
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.departments
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.group_members
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 4. in_scope couvre la tribu (même corps que V02-03, plus la tribu du responsable)
-- ---------------------------------------------------------------------------
create or replace function public.in_scope(p_membership uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.id = p_membership
      and (
        public.has_role(m.church_id, array['pastor', 'super_admin', 'welcome']::public.app_role[])
        -- Le responsable de tribu : les membres ACTIFS de SA tribu (has_role vérifie le périmètre et aal2)
        or exists (
          select 1 from public.group_members g
          where g.membership_id = m.id and g.group_type = 'tribe' and g.status = 'active'
            and public.has_role(m.church_id, array['tribe_leader']::public.app_role[], g.group_id)
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 5. Créer, renommer, archiver (super admin ou pasteur principal)
-- ---------------------------------------------------------------------------
create function public.authorize_group_change(p_church uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.has_role(p_church, array['super_admin']::public.app_role[]) or public.is_principal_pastor(p_church)) then
    raise exception 'Seuls le super admin et le pasteur principal gèrent les tribus et départements'
      using errcode = 'insufficient_privilege';
  end if;
end;
$$;
revoke all on function public.authorize_group_change(uuid) from public, anon, authenticated, service_role;

create function public.create_group(p_church uuid, p_type text, p_name text, p_description text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_id uuid;
begin
  perform public.authorize_group_change(p_church);
  select c.community_id into v_community from kairo.churches c where c.id = p_church and c.archived_at is null;
  if v_community is null then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  if p_type = 'tribe' then
    insert into public.tribes (community_id, church_id, name, description)
    values (v_community, p_church, btrim(p_name), nullif(btrim(p_description), '')) returning id into v_id;
  elsif p_type = 'department' then
    insert into public.departments (community_id, church_id, name, description)
    values (v_community, p_church, btrim(p_name), nullif(btrim(p_description), '')) returning id into v_id;
  else
    raise exception 'Type de groupe inconnu' using errcode = 'check_violation';
  end if;
  return v_id;
end;
$$;

create function public.rename_group(p_type text, p_group uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  if p_type = 'tribe' then
    select t.church_id into v_church from public.tribes t where t.id = p_group and t.archived_at is null;
  elsif p_type = 'department' then
    select d.church_id into v_church from public.departments d where d.id = p_group and d.archived_at is null;
  end if;
  if v_church is null then
    raise exception 'Groupe inconnu ou archivé' using errcode = 'no_data_found';
  end if;
  perform public.authorize_group_change(v_church);
  if p_type = 'tribe' then
    update public.tribes set name = btrim(p_name) where id = p_group;
  else
    update public.departments set name = btrim(p_name) where id = p_group;
  end if;
end;
$$;

create function public.archive_group(p_type text, p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  if p_type = 'tribe' then
    select t.church_id into v_church from public.tribes t where t.id = p_group and t.archived_at is null for update;
  elsif p_type = 'department' then
    select d.church_id into v_church from public.departments d where d.id = p_group and d.archived_at is null for update;
  end if;
  if v_church is null then
    raise exception 'Groupe inconnu ou déjà archivé' using errcode = 'no_data_found';
  end if;
  perform public.authorize_group_change(v_church);
  if exists (
    select 1 from public.member_roles r
    where r.scope_type = p_type and r.scope_id = p_group and r.archived_at is null
  ) then
    raise exception 'Ce groupe a encore un responsable : retirez-le d''abord' using errcode = 'foreign_key_violation';
  end if;

  -- Les membres quittent le groupe (l'historique reste) ; puis le groupe est archivé (règle 5)
  update public.group_members
  set status = 'left', decided_at = now(),
      decided_by_person_id = public.current_person_id((select c.community_id from kairo.churches c where c.id = v_church))
  where group_type = p_type and group_id = p_group and status in ('pending', 'active');
  if p_type = 'tribe' then
    update public.tribes set archived_at = now() where id = p_group;
  else
    update public.departments set archived_at = now() where id = p_group;
  end if;
end;
$$;

revoke all on function public.create_group(uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function public.rename_group(text, uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.archive_group(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_group(uuid, text, text, text) to authenticated;
grant execute on function public.rename_group(text, uuid, text) to authenticated;
grant execute on function public.archive_group(text, uuid) to authenticated;
