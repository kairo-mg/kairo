-- V02-08 · Accès à l'administration : dans quelles églises de cette communauté la personne connectée a-t-elle un rôle
-- d'administration ?
--
-- Un rôle d'administration = tout rôle actif SAUF « member » (super admin, pasteur, trésorier, responsables, média,
-- accueil), sur n'importe quel périmètre (toute l'église, une tribu, un département). Ce que chacun VOIT ensuite dans
-- l'administration reste décidé par les politiques RLS, rôle par rôle : cette fonction ne dit que « peut entrer ».
--
-- Elle servira aussi au choix de l'église active (V02-13). Mêmes règles que les fonctions de V02-03 : SECURITY DEFINER,
-- STABLE, search_path vide, toujours à partir de auth.uid() ; rien d'archivé ni de suspendu ne compte.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.
create function public.admin_church_ids(p_community uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select distinct r.church_id
  from public.member_roles r
  join public.memberships m on m.id = r.membership_id
  join public.persons p on p.id = m.person_id
  join kairo.churches c on c.id = r.church_id
  join kairo.communities co on co.id = c.community_id
  where p.user_id = (select auth.uid())
    and r.community_id = p_community
    and r.role <> 'member'
    and r.archived_at is null
    and m.archived_at is null
    and c.archived_at is null
    and co.status = 'active'
    and co.archived_at is null;
$$;

revoke all on function public.admin_church_ids(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_church_ids(uuid) to authenticated;
