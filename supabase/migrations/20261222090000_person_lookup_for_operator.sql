-- Correctif trouvé en production le 22 décembre 2026 : « Clé refusée » à « nommer-pasteur-principal ».
--
-- Le problème : le script d'ouverture (scripts/ouvrir-eglise.mjs) lisait la fiche d'une personne par son courriel
-- directement dans la table (GET /rest/v1/persons) avec la clé secrète. Aucune migration ne donne « select » sur
-- public.persons à service_role : en local, les privilèges PAR DÉFAUT de la CLI le donnent ; en production (« Automatically
-- expose new tables » désactivé), non. La base répondait donc 42501 (permission denied for table persons), que le
-- script prenait pour une clé refusée. Même problème pour ajouter-contact-confiance et demander-remplacement.
--
-- La correction la plus étroite en droits : PAS de « grant select on public.persons to service_role » (toute la table,
-- toutes les colonnes, toutes les communautés), mais une fonction qui rend seulement les quatre colonnes utiles, pour
-- un courriel, dans la communauté de l'église visée. Seule la clé secrète l'appelle (comme les autres fonctions du
-- script). Les fonctions qui écrivent (designate_first_principal_pastor, add_trusted_contact…) revérifient la
-- communauté, comme avant.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

create function public.person_by_email_for_church(p_church uuid, p_email text)
returns table (id uuid, first_name text, last_name text, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.first_name, p.last_name, p.user_id
  from kairo.churches c
  join public.persons p on p.community_id = c.community_id
  where c.id = p_church
    and p.email = lower(btrim(p_email))
  order by p.created_at, p.id;
$$;

comment on function public.person_by_email_for_church(uuid, text) is
  'Script d''ouverture d''une église (clé secrète seulement) : les fiches d''un courriel dans la communauté de l''église.';

revoke all on function public.person_by_email_for_church(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.person_by_email_for_church(uuid, text) to service_role;
