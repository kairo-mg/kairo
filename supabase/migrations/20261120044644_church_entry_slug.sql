-- V03-01 · L'adresse du QR de l'entrée contient le « slug » de l'église (/c/<slug>?t=<jeton>). La table kairo.churches
-- est fermée à l'API : cette fonction le donne au personnel qui affiche le QR (accueil, pasteur, super admin de CETTE
-- église, aal2), et à personne d'autre. Une adresse d'église n'est jamais exposée au public (décision 19).
-- Règle 12 : une migration fusionnée n'est jamais modifiée.
create function public.church_entry_slug(p_church uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Seuls l''accueil, le pasteur et le super admin affichent le QR de l''entrée'
      using errcode = 'insufficient_privilege';
  end if;
  return (select c.slug from kairo.churches c where c.id = p_church and c.archived_at is null);
end;
$$;

revoke all on function public.church_entry_slug(uuid) from public, anon, authenticated, service_role;
grant execute on function public.church_entry_slug(uuid) to authenticated;
