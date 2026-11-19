-- Droits EXPLICITES sur les tables (correctif trouvé en préproduction le 18 novembre 2026).
--
-- Le problème : nos migrations ne donnaient jamais « select » aux tables, elles comptaient sur les privilèges PAR DÉFAUT
-- du schéma public. La base locale de la CLI Supabase les donne à anon et authenticated pour chaque nouvelle table ;
-- un projet Supabase hébergé récent, NON. En préproduction : « permission denied for table persons » (42501), donc ni
-- fiche, ni administration, alors que tout passait en local.
--
-- La règle désormais : chaque table dit elle-même qui peut la lire, par un GRANT écrit dans sa migration. La RLS décide
-- ensuite des LIGNES ; le GRANT décide de la TABLE (vérifié avant la RLS).
--   1. authenticated lit les tables qui ont des politiques de lecture (la RLS filtre) ;
--   2. aucun droit pour anon ni authenticated sur les tables sans politique (fermées : seules les fonctions y vont) ;
--   3. plus de privilèges par défaut pour anon et authenticated dans public : une future table sans GRANT échouera
--      dans nos tests EN LOCAL, au lieu de passer en local et de casser en préproduction.
-- Aucune écriture n'est donnée : elles passent par les fonctions (create_invitation, accept_invitation…), comme avant.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. Lecture par les personnes connectées : la RLS décide des lignes
-- ---------------------------------------------------------------------------
grant select on public.persons to authenticated;
grant select on public.memberships to authenticated;
grant select on public.member_roles to authenticated;
grant select on public.invitations to authenticated;
grant select on public.audit_log to authenticated;

-- Les écritures restent fermées (V02-05) : redit ici, pour qu'aucun privilège par défaut ne les rouvre
revoke insert, update, delete, truncate, references, trigger on
  public.persons, public.memberships, public.member_roles, public.invitations, public.audit_log
  from anon, authenticated;
revoke all on public.persons, public.memberships, public.member_roles, public.invitations, public.audit_log from anon;

-- ---------------------------------------------------------------------------
-- 2. Tables sans politique : fermées à anon et authenticated (seules les fonctions SECURITY DEFINER y vont)
-- ---------------------------------------------------------------------------
revoke all on public.church_settings, public.territories, public.login_attempts, public.lockout_alerts,
  public.mfa_recovery_codes
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Plus de privilèges par défaut pour anon et authenticated sur les futures tables et séquences de public
--    (celles que crée le rôle postgres, propriétaire de nos migrations). Une nouvelle table devra son GRANT.
-- ---------------------------------------------------------------------------
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
