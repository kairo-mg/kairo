-- Correctif trouvé en relisant le code le 28 décembre 2026 : l'accueil ajoute un courriel à une personne inscrite par
-- téléphone, l'app répond « fait », mais le courriel n'est jamais reporté sur son compte en production.
--
-- Le problème (même piège que la PR 162) : après admin_update_person, la Server Action (fiche-edition-actions.ts) lisait
-- public.memberships puis public.persons avec la clé secrète. Aucune migration ne donne « select » sur ces tables à
-- service_role : en local, les privilèges PAR DÉFAUT de la CLI le donnent ; en production, non. La base répondait
-- 42501, l'action ne regardait pas l'erreur, ne trouvait pas la fiche et répondait « fait » sans rien reporter.
--
-- La correction la plus étroite en droits : pas de « grant select » sur les deux tables à service_role, mais une
-- fonction qui rend seulement le compte (user_id) de la fiche d'une appartenance de CETTE église, et seulement si la
-- fiche porte déjà ce courriel (admin_update_person vient de l'écrire, avec la session et le rôle de l'accueil).
-- Seule la clé secrète l'appelle. Règle 12 : une migration fusionnée n'est jamais modifiée.

create function public.account_for_membership_email(p_church uuid, p_membership uuid, p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id
  from public.memberships m
  join public.persons p on p.id = m.person_id and p.community_id = m.community_id
  where m.id = p_membership
    and m.church_id = p_church
    and m.archived_at is null
    and p.email = lower(btrim(p_email));
$$;

comment on function public.account_for_membership_email(uuid, uuid, text) is
  'Report du courriel ajouté par l''accueil (clé secrète seulement) : le compte de la fiche, si elle porte ce courriel.';

revoke all on function public.account_for_membership_email(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.account_for_membership_email(uuid, uuid, text) to service_role;
