-- V02-06 · Journal d'audit (cahier 6.3, règle 5) : chaque changement d'une table métier est écrit par la BASE, dans
-- un journal que PERSONNE ne peut modifier ni effacer, et que seul le super admin lit (cahier 8).
--
-- Comment lire ce fichier (dans l'ordre) :
--   1. la table audit_log ;
--   2. le déclencheur générique audit_trigger(), posé sur chaque table métier ;
--   3. l'immuabilité : aucun droit d'écriture pour les rôles de l'API (service_role compris), et des déclencheurs qui
--      refusent UPDATE, DELETE et TRUNCATE même au propriétaire de la base ;
--   4. la lecture : le super admin seulement, et seulement pour son église ;
--   5. le déclencheur posé sur les tables métier existantes.
--
-- Choix de sécurité (18 novembre 2026) :
--   - Le journal garde l'auteur sous deux formes : actor_user_id (le compte, toujours connu s'il y a une session) et
--     actor_person_id (sa fiche dans la communauté, s'il en a une). Sans session (migration, tâche planifiée), les deux
--     sont nuls et actor_db_role dit qui a écrit (postgres, service_role...).
--   - MODE « MASQUÉ » pour les tables sensibles (notes pastorales en 0.5.0, dons en 0.7.0) : le déclencheur posé avec
--     l'argument 'masque' n'écrit que les NOMS des colonnes changées, jamais leurs valeurs. Sinon, le journal, lu par
--     le super admin, lui montrerait le contenu des notes et des dons que la décision 21 lui interdit.
--   - L'anonymisation prévue par la décision 16 ne pourra pas contourner ces protections par accident : elle sera une
--     procédure dédiée, écrite et journalisée.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. La table
--    church_id est nul pour une ligne d'une table de communauté (persons, territories) : voir la lecture (section 4).
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid references kairo.churches (id) on delete restrict,
  actor_user_id uuid,
  actor_person_id uuid,
  actor_db_role text not null,
  table_name text not null check (table_name ~ '^[a-z_]+$'),
  row_id uuid not null,
  action text not null check (action in ('insert', 'update', 'archive', 'delete', 'read_sensitive')),
  -- Valeurs avant et après (null pour insert et delete respectivement) ; en mode masqué, seulement { "colonnes": [...] }
  before jsonb,
  after jsonb,
  masked boolean not null default false,
  at timestamptz not null default now()
);

create index audit_log_community_id_idx on public.audit_log (community_id);
create index audit_log_church_id_idx on public.audit_log (church_id);
create index audit_log_row_idx on public.audit_log (table_name, row_id);
create index audit_log_at_idx on public.audit_log (at);

-- ---------------------------------------------------------------------------
-- 2. Le déclencheur générique
--    SECURITY DEFINER : il écrit dans audit_log alors que personne (pas même la personne connectée) n'en a le droit.
--    Il lit community_id, church_id et id dans la ligne, quelle que soit la table : une table métier qui n'aurait pas
--    community_id fait échouer l'écriture (règle 1 : toute table métier en a un).
--    « archive » : une mise à jour qui fait passer archived_at de nul à une date.
-- ---------------------------------------------------------------------------
create function public.audit_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_masked boolean := coalesce(tg_argv[0] = 'masque', false);
  v_action text;
  v_user uuid := (select auth.uid());
  v_community uuid := (v_row ->> 'community_id')::uuid;
  v_changed text[];
begin
  if v_community is null then
    raise exception 'audit_trigger : la table % n''a pas de community_id (règle 1)', tg_table_name;
  end if;

  v_action := case tg_op
    when 'INSERT' then 'insert'
    when 'DELETE' then 'delete'
    else case
      when (v_old ->> 'archived_at') is null and (v_new ->> 'archived_at') is not null then 'archive'
      else 'update'
    end
  end;

  -- Une mise à jour qui ne change rien n'est pas un événement
  if tg_op = 'UPDATE' and v_old = v_new then
    return new;
  end if;

  if v_masked then
    -- Seulement les noms des colonnes concernées, jamais leurs valeurs
    select coalesce(array_agg(k order by k), '{}') into v_changed
    from (
      select key as k from jsonb_each(coalesce(v_new, '{}'::jsonb))
      union
      select key from jsonb_each(coalesce(v_old, '{}'::jsonb))
    ) cles
    where (v_old -> k) is distinct from (v_new -> k);
    v_old := case when v_old is not null then jsonb_build_object('colonnes', v_changed) end;
    v_new := case when v_new is not null then jsonb_build_object('colonnes', v_changed) end;
  end if;

  insert into public.audit_log (
    community_id, church_id, actor_user_id, actor_person_id, actor_db_role,
    table_name, row_id, action, before, after, masked
  ) values (
    v_community,
    (v_row ->> 'church_id')::uuid,
    v_user,
    (select p.id from public.persons p where p.community_id = v_community and p.user_id = v_user),
    -- Le rôle de l'APPELANT (authenticated, service_role...) : dans une fonction SECURITY DEFINER, current_user est le
    -- propriétaire de la fonction ; le réglage « role » garde celui posé par l'API (SET ROLE). Sans lui : la session.
    coalesce(nullif(current_setting('role', true), 'none'), session_user),
    tg_table_name,
    (v_row ->> 'id')::uuid,
    v_action,
    v_old,
    v_new,
    v_masked
  );
  return coalesce(new, old);
end;
$$;

revoke all on function public.audit_trigger() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Personne ne modifie ni n'efface le journal
--    - Rôles de l'API (anon, authenticated, service_role) : aucun droit d'écriture. service_role compris : la clé
--      secrète ne doit pas pouvoir réécrire l'histoire (« même pour les rôles applicatifs », fiche V02-06).
--    - Même le propriétaire de la base est arrêté par ces déclencheurs : UPDATE, DELETE et TRUNCATE lèvent une erreur.
--      (Un superutilisateur pourrait désactiver un déclencheur : c'est un geste volontaire, visible, pas un accident.)
-- ---------------------------------------------------------------------------
alter table public.audit_log enable row level security;

revoke all on public.audit_log from anon, authenticated, service_role;
grant select on public.audit_log to authenticated;

create function public.audit_log_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Le journal d''audit ne se modifie pas et ne s''efface pas (V02-06)'
    using errcode = 'insufficient_privilege';
end;
$$;

revoke all on function public.audit_log_immutable() from public, anon, authenticated, service_role;

create trigger audit_log_no_update_delete
  before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

create trigger audit_log_no_truncate
  before truncate on public.audit_log
  for each statement execute function public.audit_log_immutable();

-- ---------------------------------------------------------------------------
-- 4. Lecture : le super admin seulement (cahier 8), et seulement ce qui concerne SON église
--    - ligne d'une église (church_id renseigné) : super admin de cette église ;
--    - ligne d'une personne (persons, sans église) : super admin d'une église où cette personne a une appartenance
--      (sinon un super admin d'une église verrait l'historique des fiches d'une autre église de la communauté) ;
--    - autre ligne de communauté (territories) : super admin d'une église de cette communauté.
--    La double authentification exigée pour lire le journal arrive avec V02-11.
-- ---------------------------------------------------------------------------
create function public.can_read_audit_row(p_community uuid, p_church uuid, p_table text, p_row uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_church is not null then
      public.has_role(p_church, array['super_admin']::public.app_role[])
    when p_table = 'persons' then exists (
      select 1 from public.memberships m
      where m.person_id = p_row
        and public.has_role(m.church_id, array['super_admin']::public.app_role[])
    )
    else exists (
      select 1 from kairo.churches c
      where c.community_id = p_community
        and public.has_role(c.id, array['super_admin']::public.app_role[])
    )
  end;
$$;

revoke all on function public.can_read_audit_row(uuid, uuid, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.can_read_audit_row(uuid, uuid, text, uuid) to authenticated;

create policy audit_log_select_super_admin on public.audit_log
  for select to authenticated
  using (public.can_read_audit_row(community_id, church_id, table_name, row_id));

-- ---------------------------------------------------------------------------
-- 5. Le déclencheur sur chaque table métier existante. Toute nouvelle table métier le pose dans sa migration
--    (avec 'masque' si ses valeurs sont sensibles). Le test audit_log.test.sql vérifie qu'aucune n'est oubliée.
-- ---------------------------------------------------------------------------
create trigger audit after insert or update or delete on public.persons
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.memberships
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.member_roles
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.territories
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.church_settings
  for each row execute function public.audit_trigger();
