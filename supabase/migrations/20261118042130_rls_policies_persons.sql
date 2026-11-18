-- V02-04 · Politiques RLS de persons, memberships et member_roles : qui LIT quoi (matrice de SECURITE-RLS.md).
--
-- Comment lire ce fichier (dans l'ordre) :
--   1. une fonction d'aide, person_in_scope ;
--   2. les politiques de LECTURE des trois tables ;
--   3. AUCUNE écriture par l'API : droits insert, update et delete retirés à authenticated sur ces trois tables ;
--   4. la faille du TRUNCATE (et des droits TRIGGER, REFERENCES, MAINTAIN) fermée sur TOUTES les tables de public,
--      aujourd'hui et pour les tables futures.
--
-- Pourquoi pas d'écriture ici : chaque façon d'écrire a ses propres garde-fous, décrits dans sa tâche (invitations et
-- activation : V02-09 et V02-10 ; rôles, par le pasteur principal seulement, avec aal2 : V02-14, décision 21 ;
-- inscription et modification d'une fiche : 0.3.0). Ouvrir l'écriture maintenant créerait des chemins sans eux.
-- Chaque tâche future redonnera EXPLICITEMENT le droit dont elle a besoin, avec sa politique et ses tests.
--
-- Les politiques s'additionnent : si une seule dit oui, la ligne est visible.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. person_in_scope : cette personne a-t-elle une appartenance dans mon périmètre ?
--    SECURITY DEFINER comme les fonctions de V02-03 : la politique de persons ne dépend ainsi pas de celle de
--    memberships (deux politiques imbriquées sont plus difficiles à prouver, et peuvent tourner en rond).
-- ---------------------------------------------------------------------------
create function public.person_in_scope(p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.person_id = p_person
      and public.in_scope(m.id)
  );
$$;

revoke all on function public.person_in_scope(uuid) from public, anon, authenticated, service_role;
grant execute on function public.person_in_scope(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Lecture
--    « (select ...) » autour des fonctions : Postgres les évalue une fois par requête quand il le peut, pas une fois
--    par ligne (guide SECURITE-RLS, « politique lente »).
-- ---------------------------------------------------------------------------

-- persons : sa propre fiche ; et pour le pasteur, le super admin et l'accueil, les fiches des personnes qui ont une
-- appartenance dans LEUR église (in_scope). Personne d'autre : ni un autre fidèle, ni le trésorier, ni une autre église.
create policy persons_select_self on public.persons
  for select to authenticated
  using (id = (select public.current_person_id(community_id)));

create policy persons_select_in_scope on public.persons
  for select to authenticated
  using (public.person_in_scope(id));

-- memberships : les siennes ; et celles de l'église pour le pasteur, le super admin et l'accueil
create policy memberships_select_self on public.memberships
  for select to authenticated
  using (person_id = (select public.current_person_id(community_id)));

create policy memberships_select_in_scope on public.memberships
  for select to authenticated
  using (public.in_scope(id));

-- member_roles : ses propres rôles ; et, pour le pasteur et le super admin, les rôles de leur église (ils gèrent
-- les rôles, V02-14). L'accueil n'en a pas besoin : il ne les voit pas.
create policy member_roles_select_self on public.member_roles
  for select to authenticated
  using (
    exists (
      select 1
      from public.memberships m
      where m.id = member_roles.membership_id
        and m.person_id = (select public.current_person_id(member_roles.community_id))
    )
  );

create policy member_roles_select_church_admins on public.member_roles
  for select to authenticated
  using (public.has_role(church_id, array['pastor', 'super_admin']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- 3. Aucune écriture par l'API sur ces trois tables (défense en profondeur : même une politique trop large
--    ajoutée par erreur ne suffirait pas, il faudrait aussi rendre le droit)
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.persons from authenticated;
revoke insert, update, delete on public.memberships from authenticated;
revoke insert, update, delete on public.member_roles from authenticated;

-- ---------------------------------------------------------------------------
-- 4. TRUNCATE, TRIGGER, REFERENCES et MAINTAIN : jamais pour anon ni authenticated, sur aucune table de public
--    Sur Supabase, toute table de public donne par défaut TOUS les droits à anon et authenticated. Or TRUNCATE ne
--    passe PAS par la RLS : un compte qui ne voit aucune ligne pouvait vider la table (essayé le 18 novembre 2026 sur
--    church_settings, dans une transaction annulée). L'API (PostgREST) n'envoie jamais de TRUNCATE, mais la première
--    fonction SQL mal écrite l'aurait permis. MAINTAIN (Postgres 17) permet VACUUM, REINDEX et LOCK : inutile aussi.
--    On le retire sur toutes les tables existantes, puis dans les droits par défaut des tables FUTURES créées par nos
--    migrations (rôle postgres). Le test privileges.test.sql garde cette règle verte.
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in select c.oid::regclass as nom from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
  loop
    execute format('revoke truncate, trigger, references, maintain on %s from anon, authenticated', t.nom);
  end loop;
end;
$$;

alter default privileges for role postgres in schema public
  revoke truncate, trigger, references, maintain on tables from anon, authenticated;
