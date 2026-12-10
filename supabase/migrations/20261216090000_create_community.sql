-- Lot 36 · Créer une communauté et sa PREMIÈRE église en production (script pnpm admin:ouvrir-eglise creer-communaute).
--
-- Jusqu'ici, seules les données de test (seed.sql, seed-preprod.sql) créaient une communauté : elles ne vont jamais en
-- production. La console (1.1.0, V11-16 et V11-17) remplacera ce script ; d'ici là, l'équipe Kaïro le lance avec la clé
-- secrète, comme create_first_invitation (lot R1).
--
-- Ce que crée create_community_with_first_church, en UNE transaction (tout ou rien) :
--   - la communauté (nom, couleur principale, thème, langue, cellule ca-central : la seule au pilote) ;
--   - son domaine principal (dns_status « pending » : rien ne le lit encore, Vercel vérifie le domaine de son côté) ;
--   - l'état de chaque module (public.module_keys()), actif s'il est dans la liste reçue ;
--   - la première église (ville, pays, langue, fuseau, devise) ; ses réglages (church_settings) viennent du déclencheur
--     qui existe déjà.
-- Aucune donnée de personne : les fidèles s'inscrivent par le QR, le premier super admin et le premier pasteur
-- principal viennent ensuite (create_first_invitation, designate_first_principal_pastor).
--
-- set_community_logo pose (ou remplace) le chemin du logo, APRÈS que le script a envoyé le fichier dans le
-- compartiment « branding » : le logo vient de Kaïro, jamais de l'église (V07-11, branding_bucket).
--
-- Les deux fonctions sont réservées à la clé secrète (service_role) et journalisées dans audit_log.
-- Aucune table : rien à isoler de plus, aucun GRANT de table.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- ---------------------------------------------------------------------------
-- 1. La communauté, son domaine, ses modules et sa première église
-- ---------------------------------------------------------------------------
create function public.create_community_with_first_church(
  p_community_slug text,
  p_community_name text,
  p_host text,
  p_primary_color text,
  p_theme jsonb,
  p_locale text,
  p_enabled_modules text[],
  p_church_slug text,
  p_church_name text,
  p_city text,
  p_country text,
  p_timezone text,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cell uuid;
  v_community uuid;
  v_church uuid;
  v_host text := lower(btrim(p_host));
  v_role text := coalesce(nullif(current_setting('role', true), 'none'), session_user);
begin
  -- Les vérifications qui donnent un message clair ; les contraintes des tables restent la dernière barrière
  -- (forme des slugs, couleur, thème, pays, devise).
  if exists (select 1 from kairo.communities where slug = p_community_slug) then
    raise exception 'Une communauté porte déjà ce slug' using errcode = 'unique_violation';
  end if;
  if exists (select 1 from kairo.community_domains where host = v_host) then
    raise exception 'Ce domaine est déjà relié à une communauté' using errcode = 'unique_violation';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_timezone) then
    raise exception 'Fuseau horaire inconnu' using errcode = 'check_violation';
  end if;
  if exists (select 1 from unnest(coalesce(p_enabled_modules, '{}')) as m(cle) where not (m.cle = any (public.module_keys()))) then
    raise exception 'Module inconnu' using errcode = 'check_violation';
  end if;
  -- Même règle que set_church_module : la série de présences demande les présences
  if 'streak' = any (coalesce(p_enabled_modules, '{}')) and not ('presences' = any (p_enabled_modules)) then
    raise exception 'La série de présences demande le module des présences' using errcode = 'check_violation';
  end if;

  select id into v_cell from kairo.cells where region = 'ca-central';
  if v_cell is null then
    raise exception 'Cellule ca-central introuvable' using errcode = 'no_data_found';
  end if;

  insert into kairo.communities (slug, name, status, primary_color, default_locale, theme, cell_id)
  values (p_community_slug, btrim(p_community_name), 'active', p_primary_color, p_locale, coalesce(p_theme, '{}'::jsonb), v_cell)
  returning id into v_community;

  insert into kairo.community_domains (community_id, host, is_primary, dns_status)
  values (v_community, v_host, true, 'pending');

  insert into kairo.community_modules (community_id, module_key, enabled)
  select v_community, k.cle, k.cle = any (coalesce(p_enabled_modules, '{}'))
  from unnest(public.module_keys()) as k(cle);

  insert into kairo.churches (community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
  values (v_community, null, v_cell, p_church_slug, btrim(p_church_name), btrim(p_city), p_country, p_locale, p_timezone,
          p_currency)
  returning id into v_church;

  -- Le journal : les tables de la plateforme n'ont pas le déclencheur générique (communities n'a pas de community_id) ;
  -- community_modules et church_settings, elles, l'ont déjà.
  insert into public.audit_log (community_id, church_id, actor_db_role, table_name, row_id, action, after)
  select v_community, null, v_role, 'communities', v_community, 'insert', to_jsonb(co)
  from kairo.communities co where co.id = v_community;
  insert into public.audit_log (community_id, church_id, actor_db_role, table_name, row_id, action, after)
  select v_community, null, v_role, 'community_domains', d.id, 'insert', to_jsonb(d)
  from kairo.community_domains d where d.community_id = v_community;
  insert into public.audit_log (community_id, church_id, actor_db_role, table_name, row_id, action, after)
  select v_community, v_church, v_role, 'churches', v_church, 'insert', to_jsonb(c)
  from kairo.churches c where c.id = v_church;

  return jsonb_build_object('community_id', v_community, 'church_id', v_church);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Le logo de la communauté (après l'envoi du fichier dans « branding »)
--    Le chemin a une seule forme possible : communities/<id de la communauté>/logo.<png|svg|webp>.
-- ---------------------------------------------------------------------------
create function public.set_community_logo(p_community uuid, p_logo_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
begin
  if p_logo_path is null
     or p_logo_path !~ ('^communities/' || p_community::text || '/logo\.(png|svg|webp)$') then
    raise exception 'Chemin de logo invalide' using errcode = 'check_violation';
  end if;
  select jsonb_build_object('logo_path', logo_path) into v_before
  from kairo.communities where id = p_community and archived_at is null;
  if v_before is null then
    raise exception 'Communauté inconnue ou archivée' using errcode = 'no_data_found';
  end if;

  update kairo.communities set logo_path = p_logo_path where id = p_community;

  insert into public.audit_log (community_id, church_id, actor_db_role, table_name, row_id, action, before, after)
  values (p_community, null, coalesce(nullif(current_setting('role', true), 'none'), session_user), 'communities',
          p_community, 'update', v_before, jsonb_build_object('logo_path', p_logo_path));
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Les droits : la clé secrète seulement
-- ---------------------------------------------------------------------------
revoke all on function public.create_community_with_first_church(
  text, text, text, text, jsonb, text, text[], text, text, text, text, text, text
) from public, anon, authenticated, service_role;
revoke all on function public.set_community_logo(uuid, text) from public, anon, authenticated, service_role;

grant execute on function public.create_community_with_first_church(
  text, text, text, text, jsonb, text, text[], text, text, text, text, text, text
) to service_role;
grant execute on function public.set_community_logo(uuid, text) to service_role;
