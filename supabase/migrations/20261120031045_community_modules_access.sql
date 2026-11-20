-- V03-13 · Les modules optionnels (cahier 4.12, décision 5), vérifiés à TROIS endroits (règle 11) : l'interface et le
-- serveur (hasModule, packages/core) et la base (has_module, ici, pour les politiques des tables de chaque module).
--
--   module_keys()                       : la liste des modules connus ; la même que packages/core/src/modules.ts (un test
--                                         compare les deux) ;
--   has_module(église, module)          : le module est-il actif pour la communauté de cette église ?
--   church_modules(église)              : l'état de chaque module, pour les membres de l'église ;
--   set_church_module(église, module, oui/non) : le SUPER ADMIN de l'église l'active ou le désactive (planche « Accès et
--                                         modules ») ; journalisé. Désactiver ne supprime AUCUNE donnée (cahier 4.12).
-- Dépendance : « streak » (série de présences) demande « presences ».
-- Les modules sont réglés par COMMUNAUTÉ (kairo.community_modules) : au pilote, une église par communauté. Pour une
-- communauté de plusieurs églises, qui décide reste à trancher (noté dans la fiche 0.3.0).
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- Un identifiant par ligne, pour le journal d'audit (la clé primaire reste communauté + module)
alter table kairo.community_modules add column id uuid not null default gen_random_uuid() unique;

create trigger audit after insert or update or delete on kairo.community_modules
  for each row execute function public.audit_trigger();

create function public.module_keys()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['presences', 'pastoral_care', 'donations', 'live', 'announcements', 'agenda', 'birthdays', 'streak'];
$$;

create function public.has_module(p_church uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from kairo.community_modules cm
    join kairo.churches c on c.community_id = cm.community_id
    where c.id = p_church and cm.module_key = p_key and cm.enabled
  );
$$;

create function public.church_modules(p_church uuid)
returns table (module_key text, enabled boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select k.cle, coalesce(cm.enabled, false)
  from unnest(public.module_keys()) as k(cle)
  join kairo.churches c on c.id = p_church
  left join kairo.community_modules cm on cm.community_id = c.community_id and cm.module_key = k.cle
  where public.is_church_member(p_church);
$$;

create function public.set_church_module(p_church uuid, p_key text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
begin
  if not public.has_role(p_church, array['super_admin']::public.app_role[]) then
    raise exception 'Seul le super admin active ou désactive un module' using errcode = 'insufficient_privilege';
  end if;
  if not (p_key = any (public.module_keys())) then
    raise exception 'Module inconnu' using errcode = 'check_violation';
  end if;
  select c.community_id into v_community from kairo.churches c where c.id = p_church;

  -- Dépendance : la série de présences demande les présences
  if p_enabled and p_key = 'streak' and not public.has_module(p_church, 'presences') then
    raise exception 'La série de présences demande le module des présences' using errcode = 'check_violation';
  end if;
  if not p_enabled and p_key = 'presences' and public.has_module(p_church, 'streak') then
    raise exception 'Désactivez d''abord la série de présences' using errcode = 'check_violation';
  end if;

  insert into kairo.community_modules (community_id, module_key, enabled)
  values (v_community, p_key, p_enabled)
  on conflict (community_id, module_key) do update set enabled = excluded.enabled;
end;
$$;

revoke all on function public.module_keys() from public, anon, authenticated, service_role;
revoke all on function public.has_module(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.church_modules(uuid) from public, anon, authenticated, service_role;
revoke all on function public.set_church_module(uuid, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.module_keys() to authenticated;
grant execute on function public.has_module(uuid, text) to authenticated;
grant execute on function public.church_modules(uuid) to authenticated;
grant execute on function public.set_church_module(uuid, text, boolean) to authenticated;
