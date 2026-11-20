-- V03-14 · Les réglages de l'église (cahier 4.10, décision 21), modifiés dans l'administration de l'église, jamais dans
-- la console (décision 20).
--
--   - lire : le pasteur et le super admin de l'église ;
--   - modifier le seuil d'absence et la politique d'adhésion aux départements : le super admin ou le pasteur principal
--     (update_church_settings, la seule écriture : aucun droit d'écriture direct) ;
--   - la durée de conservation des notes (notes_retention_years, de 1 à 10) : le PASTEUR PRINCIPAL seulement. La RLS
--     filtre des lignes, pas des colonnes : un déclencheur « before update » refuse tout changement de cette colonne par
--     un autre que lui, quel que soit le chemin (fonction, console, clé secrète). Seule une maintenance directe en SQL,
--     sans jeton (migration), y échappe.
--     La nouvelle durée ne vaut que pour les archivages FUTURS : la date d'effacement d'une note est fixée à son
--     archivage (notes, 0.5.0) et ne change pas ensuite.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

create policy church_settings_select_staff on public.church_settings
  for select to authenticated
  using (public.has_role(church_id, array['pastor', 'super_admin']::public.app_role[]));

-- Règle 1 : le GRANT explicite (lecture) ; l'écriture passe par la fonction
grant select on public.church_settings to authenticated;

create function public.guard_notes_retention()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.notes_retention_years is distinct from old.notes_retention_years then
    -- Une maintenance directe en SQL (sans jeton du tout) : une migration ; tout appel par l'API a un jeton
    if coalesce(current_setting('request.jwt.claims', true), '') in ('', '{}') then
      return new;
    end if;
    if not public.is_principal_pastor(new.church_id) then
      raise exception 'Seul le pasteur principal modifie la durée de conservation des notes'
        using errcode = 'insufficient_privilege';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_notes_retention() from public, anon, authenticated, service_role;

create trigger guard_notes_retention before update on public.church_settings
  for each row execute function public.guard_notes_retention();

create function public.update_church_settings(
  p_church uuid,
  p_absence_threshold integer,
  p_dept_join_policy text,
  p_notes_retention_years integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.has_role(p_church, array['super_admin']::public.app_role[]) or public.is_principal_pastor(p_church)) then
    raise exception 'Seuls le super admin et le pasteur principal modifient les réglages'
      using errcode = 'insufficient_privilege';
  end if;
  -- Les valeurs sont vérifiées par les contraintes de la table (seuil d'au moins 1, politique connue, durée de 1 à 10) ;
  -- la durée de conservation, par le déclencheur
  update public.church_settings
  set absence_threshold = p_absence_threshold,
      dept_join_policy = p_dept_join_policy,
      notes_retention_years = p_notes_retention_years
  where church_id = p_church;
  if not found then
    raise exception 'Réglages introuvables' using errcode = 'no_data_found';
  end if;
end;
$$;

revoke all on function public.update_church_settings(uuid, integer, text, integer) from public, anon, authenticated, service_role;
grant execute on function public.update_church_settings(uuid, integer, text, integer) to authenticated;
