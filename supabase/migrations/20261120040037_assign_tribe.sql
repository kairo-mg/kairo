-- V03-12 · Assigner une personne à une tribu (cahier 4.3) : l'accueil, le pasteur ou le super admin, avec aal2.
--
--   assign_tribe(appartenance, tribu) : la personne entre dans cette tribu ; sa tribu précédente est quittée (une seule
--                                       tribu active par personne, l'historique reste). Tribu vide (null) : elle n'a plus
--                                       de tribu.
-- Assigner une tribu ouvre au responsable de cette tribu la fiche de la personne (in_scope, V03-10) : c'est pourquoi la
-- base le réserve à l'accueil, au pasteur et au super admin, et le journalise (déclencheur d'audit de group_members).
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

create function public.assign_tribe(p_membership uuid, p_tribe uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships := public.active_membership(p_membership);
  v_actor uuid;
begin
  if not public.has_role(v_membership.church_id, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Seuls l''accueil, le pasteur et le super admin assignent une tribu' using errcode = 'insufficient_privilege';
  end if;
  if p_tribe is not null and not exists (
    select 1 from public.tribes t where t.id = p_tribe and t.church_id = v_membership.church_id and t.archived_at is null
  ) then
    raise exception 'Tribu inconnue, archivée ou d''une autre église' using errcode = 'foreign_key_violation';
  end if;
  -- Déjà dans cette tribu : rien à faire
  if p_tribe is not null and exists (
    select 1 from public.group_members g
    where g.membership_id = v_membership.id and g.group_type = 'tribe' and g.group_id = p_tribe and g.status = 'active'
  ) then
    return;
  end if;
  v_actor := public.current_person_id(v_membership.community_id);

  update public.group_members
  set status = 'left', decided_by_person_id = v_actor, decided_at = now()
  where membership_id = v_membership.id and group_type = 'tribe' and status = 'active';

  if p_tribe is not null then
    insert into public.group_members (
      community_id, church_id, membership_id, group_type, group_id, status, decided_by_person_id, decided_at
    ) values (
      v_membership.community_id, v_membership.church_id, v_membership.id, 'tribe', p_tribe, 'active', v_actor, now()
    );
  end if;
end;
$$;

revoke all on function public.assign_tribe(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.assign_tribe(uuid, uuid) to authenticated;
