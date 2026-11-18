-- V02-03 · Fonctions d'autorisation : écrites UNE fois, utilisées par toutes les politiques RLS (guide SECURITE-RLS,
-- règle 4). Elles répondent à « qui suis-je ? » et « ai-je ce droit ? », toujours à partir de la personne connectée
-- (auth.uid()), JAMAIS d'un identifiant de personne passé en paramètre : sinon on pourrait se faire passer pour un autre.
--
-- Pour les quatre fonctions :
--   - SECURITY DEFINER : elles lisent persons, memberships et member_roles sans passer par leur RLS. C'est
--     indispensable : une politique de member_roles qui appelle has_role, qui lit member_roles, tournerait en rond.
--   - set search_path = '' et noms complets (public.memberships) : personne ne peut glisser une table, une fonction
--     ou un opérateur du même nom devant les nôtres (voir le test « search_path » d'authorization.test.sql).
--   - STABLE : même réponse dans une même requête ; Postgres peut l'évaluer une fois au lieu d'une fois par ligne.
--   - Une communauté suspendue ou archivée, une église archivée, un rôle ou une appartenance archivés ne donnent
--     AUCUN droit. Dans le doute, la réponse est non (false ou null), jamais oui.
--   - EXECUTE retiré à tous, puis accordé à authenticated seulement (les politiques s'exécutent avec ses droits).
-- La double authentification (aal2) n'est PAS vérifiée ici : V02-11. Ces fonctions disent seulement qui a quel rôle.
-- Règle 12 : une migration fusionnée n'est jamais modifiée ; pour changer une fonction, « create or replace » dans
-- une nouvelle migration (la partie « tribu » d'in_scope arrivera ainsi en 0.3.0).

-- ---------------------------------------------------------------------------
-- 1. current_person_id : ma fiche dans cette communauté (ou null)
-- ---------------------------------------------------------------------------
create function public.current_person_id(p_community uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.persons p
  join kairo.communities co on co.id = p.community_id
  where p.community_id = p_community
    and p.user_id = (select auth.uid())
    and co.status = 'active'
    and co.archived_at is null;
$$;

-- ---------------------------------------------------------------------------
-- 2. has_role : ai-je l'un de ces rôles dans cette église ?
--    SÛR PAR DÉFAUT (décidé le 18 novembre 2026) :
--      - sans p_scope_id : seuls les rôles sur TOUTE l'église comptent. Un responsable de tribu n'est pas
--        « responsable » de toute l'église : has_role(église, ['tribe_leader']) lui répond non ;
--      - avec p_scope_id : un rôle sur CE périmètre précis, ou un rôle sur toute l'église.
--    Ainsi, une politique écrite trop vite n'ouvre jamais une église entière à un rôle limité à une tribu.
-- ---------------------------------------------------------------------------
create function public.has_role(
  p_church uuid,
  p_roles public.app_role[],
  p_scope_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_roles r
    join public.memberships m on m.id = r.membership_id
    join public.persons p on p.id = m.person_id
    join kairo.churches c on c.id = r.church_id
    join kairo.communities co on co.id = c.community_id
    where p.user_id = (select auth.uid())
      and r.church_id = p_church
      and r.role = any (p_roles)
      and (r.scope_type = 'church' or (p_scope_id is not null and r.scope_id = p_scope_id))
      and r.archived_at is null
      and m.archived_at is null
      and c.archived_at is null
      and co.status = 'active'
      and co.archived_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. in_scope : cette appartenance (cette fiche) est-elle dans mon périmètre ?
--    Matrice de SECURITE-RLS.md (cahier, sections 3 et 8), ligne « Fiches de sa tribu » :
--      - pasteur, super admin et accueil : toute l'église de cette fiche ;
--      - responsable de tribu : sa tribu. LES TRIBUS ARRIVENT EN 0.3.0 : cette partie sera ajoutée alors
--        (create or replace). En attendant, un responsable de tribu ne voit aucune fiche par in_scope ;
--      - responsable de département, trésorier, média : NON (la matrice ne leur ouvre pas les fiches).
--    Sa propre fiche ne passe pas par ici : c'est current_person_id (politique « self » de V02-04).
-- ---------------------------------------------------------------------------
create function public.in_scope(p_membership uuid)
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
      and public.has_role(m.church_id, array['pastor', 'super_admin', 'welcome']::public.app_role[])
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. is_principal_pastor : suis-je le pasteur PRINCIPAL de cette église ? (décision 21)
--    C'est lui seul qui attribue les rôles sensibles et ouvre l'accès aux données sensibles (V02-14).
--    Un pasteur adjoint (pastor sans is_lead) répond non.
-- ---------------------------------------------------------------------------
create function public.is_principal_pastor(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.member_roles r
    join public.memberships m on m.id = r.membership_id
    join public.persons p on p.id = m.person_id
    join kairo.churches c on c.id = r.church_id
    join kairo.communities co on co.id = c.community_id
    where p.user_id = (select auth.uid())
      and r.church_id = p_church
      and r.role = 'pastor'
      and r.is_lead
      and r.scope_type = 'church'
      and r.archived_at is null
      and m.archived_at is null
      and c.archived_at is null
      and co.status = 'active'
      and co.archived_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- 5. Droits : personne d'autre que les comptes connectés (et le propriétaire)
-- ---------------------------------------------------------------------------
revoke all on function public.current_person_id(uuid) from public, anon, authenticated, service_role;
revoke all on function public.has_role(uuid, public.app_role[], uuid) from public, anon, authenticated, service_role;
revoke all on function public.in_scope(uuid) from public, anon, authenticated, service_role;
revoke all on function public.is_principal_pastor(uuid) from public, anon, authenticated, service_role;

grant execute on function public.current_person_id(uuid) to authenticated;
grant execute on function public.has_role(uuid, public.app_role[], uuid) to authenticated;
grant execute on function public.in_scope(uuid) to authenticated;
grant execute on function public.is_principal_pastor(uuid) to authenticated;
