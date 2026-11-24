-- V05-10 · Archiver n'est pas supprimer (cahier 4.19, règle 5). La personne quitte l'église ou ne vient plus.
--
--   archive_membership(appartenance) : pasteur ou super admin de l'église (aal2).
--     - le statut passe à « left » (« Parti ») et archived_at est posé : la fiche sort des listes (motif « archive »
--       dans l'historique des statuts, V05-06) ;
--     - ses adhésions actives ou en attente (tribu, départements) passent à « left » : l'historique reste ;
--     - ses notes pastorales vont au DOSSIER RESTREINT (restricted : seul le pasteur principal les lit, V05-03), avec
--       une date d'effacement : maintenant + la durée de conservation de l'église (notes_retention_years, décision 21).
--       Une note déjà restreinte garde sa date. L'effacement lui-même est fait par un job (V05-12, lot 18) ;
--     - ses alertes d'absence ouvertes sont closes ;
--     - présences, foyer, étapes et historique sont gardés.
--     Refusé tant que la personne a un rôle actif dans cette église (le lui retirer d'abord, V02-14) : on n'archive pas
--     un responsable par mégarde.
--   restore_membership(appartenance) : mêmes droits. Le statut d'avant l'archivage revient (motif « restore ») ; les
--     notes qui n'ont pas encore atteint leur date d'effacement sortent du dossier restreint. Les adhésions aux groupes
--     ne reviennent pas : on les redonne au besoin (la personne a pu changer).
-- Tout est journalisé par les déclencheurs d'audit. Règle 12 : jamais modifiée une fois fusionnée.

create function public.archive_membership(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
  v_retention integer;
begin
  select * into v_membership from public.memberships where id = p_membership and archived_at is null;
  if v_membership.id is null
     or not public.has_role(v_membership.church_id, array['pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Seuls le pasteur et le super admin archivent une fiche' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.member_roles r where r.membership_id = p_membership and r.archived_at is null) then
    raise exception 'Cette personne a encore un rôle : le lui retirer d''abord' using errcode = 'foreign_key_violation';
  end if;

  select s.notes_retention_years into v_retention from public.church_settings s where s.church_id = v_membership.church_id;

  perform set_config('kairo.status_reason', 'archive', true);
  update public.memberships set status = 'left', archived_at = now() where id = p_membership;
  perform set_config('kairo.status_reason', '', true);

  update public.group_members
  set status = 'left', decided_by_person_id = public.current_person_id(v_membership.community_id), decided_at = now()
  where membership_id = p_membership and status in ('pending', 'active');

  update public.pastoral_notes
  set restricted = true, erase_after = now() + make_interval(years => coalesce(v_retention, 5))
  where membership_id = p_membership and not restricted;

  update public.absence_alerts set status = 'done' where membership_id = p_membership and status = 'open';
end;
$$;

create function public.restore_membership(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
  v_previous public.membership_status;
begin
  select * into v_membership from public.memberships where id = p_membership and archived_at is not null;
  if v_membership.id is null
     or not public.has_role(v_membership.church_id, array['pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Seuls le pasteur et le super admin restaurent une fiche' using errcode = 'insufficient_privilege';
  end if;

  -- Le statut d'avant le dernier archivage ; à défaut, « assemblée »
  select h.old_status into v_previous
  from public.membership_status_history h
  where h.membership_id = p_membership and h.reason = 'archive'
  order by h.changed_at desc
  limit 1;

  perform set_config('kairo.status_reason', 'restore', true);
  -- Une seconde appartenance active dans la même église : refusée par l'index unique (23505)
  update public.memberships
  set status = coalesce(v_previous, 'assembly'), archived_at = null
  where id = p_membership;
  perform set_config('kairo.status_reason', '', true);

  update public.pastoral_notes
  set restricted = false, erase_after = null
  where membership_id = p_membership and restricted and not legal_hold and erase_after > now();
end;
$$;

revoke all on function public.archive_membership(uuid), public.restore_membership(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.archive_membership(uuid), public.restore_membership(uuid) to authenticated;
