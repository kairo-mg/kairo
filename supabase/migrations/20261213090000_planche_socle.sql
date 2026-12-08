-- Socle de la fidélité à la planche v1.6 (décisions de Melki, 3 décembre 2026) :
--   1. le thème accepte trois rôles de plus : « surface-page » (fond de la page), « line » (lignes et séparations) et
--      « card-line » (contour des cartes ; égal au fond de carte quand les cartes n'ont pas de bordure) ;
--   2. un département peut avoir une icône, choisie dans une LISTE FERMÉE (jamais un nom ou un dessin libre) ;
--   3. une tribu peut avoir le lien de son groupe WhatsApp (« Rejoindre le groupe WhatsApp », planche « Mon église ») ;
--   4. l'espace fidèle reçoit l'icône de chaque département et le lien de SA tribu.
--
-- Le lien WhatsApp est dans une table à part (tribe_links) : le lien d'invitation d'un groupe privé ne se donne qu'aux
-- membres de cette tribu, à son responsable et à l'administration (pasteur, super admin). La table des tribus, elle,
-- est lisible par toute l'église (noms des tribus).

-- ---------------------------------------------------------------------------
-- 1. Les rôles du thème (même liste que THEME_ROLES dans packages/core/src/schemas/theme.ts)
-- ---------------------------------------------------------------------------
create or replace function kairo.is_valid_theme(p_theme jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- CASE garantit l'ordre : on ne regarde les clés que si c'est bien un objet (jsonb_each échoue sinon)
  select case
    when p_theme is null or jsonb_typeof(p_theme) <> 'object' then false
    else not exists (
      select 1
      from jsonb_each(p_theme) as role(name, value)
      where jsonb_typeof(role.value) <> 'string'
        or case
          -- Un rôle de couleur : « #rrggbb », rien d'autre
          when role.name = any (array[
              'brand-primary', 'brand-primary-light', 'brand-primary-dark', 'brand-secondary',
              'surface', 'surface-muted', 'text-body', 'text-strong',
              'success', 'danger', 'info', 'warning',
              'accent-1', 'accent-2', 'accent-3', 'accent-4', 'accent-5', 'accent-6',
              'surface-page', 'line', 'card-line'
            ]) then (role.value #>> '{}') !~ '^#[0-9a-fA-F]{6}$'
          -- Un rôle de police : un mot de la liste fermée, en minuscules, rien d'autre
          when role.name = any (array['font-heading', 'font-body'])
            then (role.value #>> '{}') <> all (array['montserrat', 'system'])
          -- Toute autre clé est refusée
          else true
        end
    )
  end;
$$;
revoke all on function kairo.is_valid_theme(jsonb) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. L'icône d'un département (même liste que DEPARTMENT_ICONS dans packages/core/src/groups.ts)
-- ---------------------------------------------------------------------------
alter table public.departments add column icon text;
alter table public.departments add constraint departments_icon_valid check (
  icon is null or icon in ('music', 'door', 'smile', 'camera', 'heart', 'users', 'megaphone', 'chat', 'home', 'lamp')
);

-- ---------------------------------------------------------------------------
-- 3. Le lien du groupe WhatsApp d'une tribu
-- ---------------------------------------------------------------------------
create table public.tribe_links (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  tribe_id uuid not null unique,
  -- Seulement une invitation WhatsApp : https://chat.whatsapp.com/<code>
  whatsapp_url text not null check (whatsapp_url ~ '^https://chat\.whatsapp\.com/[A-Za-z0-9]{10,40}$'),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, church_id, tribe_id) references public.tribes (community_id, church_id, id) on delete restrict
);
create index tribe_links_church_idx on public.tribe_links (community_id, church_id);

alter table public.tribe_links enable row level security;

-- Lecture : l'administration de l'église (pasteur, super admin), le responsable de CETTE tribu, ses membres actifs
create policy tribe_links_select on public.tribe_links
  for select to authenticated
  using (
    public.has_role(church_id, array['pastor', 'super_admin']::public.app_role[])
    or public.has_role(church_id, array['tribe_leader']::public.app_role[], tribe_id)
    or exists (
      select 1 from public.group_members g
      join public.memberships m on m.id = g.membership_id and m.archived_at is null
      where g.group_type = 'tribe' and g.group_id = tribe_links.tribe_id and g.status = 'active'
        and m.person_id = (select public.current_person_id(tribe_links.community_id))
    )
  );

grant select on public.tribe_links to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.tribe_links from authenticated;
revoke all on public.tribe_links from anon;

create trigger audit after insert or update or delete on public.tribe_links
  for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------------
-- 4. Changer l'icône d'un département ou le lien d'une tribu
--    - icône : le super admin ou le pasteur principal (comme renommer un groupe, authorize_group_change) ;
--    - lien WhatsApp : les mêmes, ou le responsable de CETTE tribu (planche : « lien enregistré par le responsable »).
--    Un lien vide (null) retire le lien. Un groupe archivé ou inconnu est refusé.
-- ---------------------------------------------------------------------------
create function public.set_group_presentation(p_type text, p_group uuid, p_icon text, p_whatsapp text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
  v_community uuid;
begin
  if not public.my_session_is_active() then
    raise exception 'Session inactive' using errcode = 'insufficient_privilege';
  end if;
  if p_type = 'department' then
    select d.church_id, d.community_id into v_church, v_community
    from public.departments d where d.id = p_group and d.archived_at is null;
  elsif p_type = 'tribe' then
    select t.church_id, t.community_id into v_church, v_community
    from public.tribes t where t.id = p_group and t.archived_at is null;
  end if;
  if v_church is null then
    raise exception 'Groupe inconnu ou archivé' using errcode = 'no_data_found';
  end if;

  if p_type = 'department' then
    perform public.authorize_group_change(v_church);
    update public.departments set icon = p_icon where id = p_group;
    return;
  end if;

  if not (public.has_role(v_church, array['super_admin']::public.app_role[])
          or public.is_principal_pastor(v_church)
          or public.has_role(v_church, array['tribe_leader']::public.app_role[], p_group)) then
    raise exception 'Seuls le super admin, le pasteur principal et le responsable de la tribu changent ce lien'
      using errcode = 'insufficient_privilege';
  end if;
  if nullif(btrim(p_whatsapp), '') is null then
    delete from public.tribe_links where tribe_id = p_group;
  else
    insert into public.tribe_links (community_id, church_id, tribe_id, whatsapp_url)
    values (v_community, v_church, p_group, btrim(p_whatsapp))
    on conflict (tribe_id) do update set whatsapp_url = excluded.whatsapp_url, updated_at = now();
  end if;
end;
$$;

revoke all on function public.set_group_presentation(text, uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.set_group_presentation(text, uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. L'espace fidèle : le lien de SA tribu (my_church_groups) et l'icône de chaque département (fidele_eglise)
-- ---------------------------------------------------------------------------
create or replace function public.my_church_groups(p_community uuid)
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

  -- Sa tribu (membre active) : le lien WhatsApp n'est donné qu'à ses membres
  select jsonb_build_object(
           'id', t.id,
           'name', t.name,
           'leader', private.group_leader_label(v_church, 'tribe_leader', 'tribe', t.id),
           'members', private.group_member_count(v_church, 'tribe', t.id),
           'whatsapp', (select l.whatsapp_url from public.tribe_links l where l.tribe_id = t.id))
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
             'id', d.id, 'name', d.name, 'icon', d.icon,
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
