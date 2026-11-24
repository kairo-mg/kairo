-- V05-12 · Effacement des dossiers restreints arrivés à échéance (décision 16). Chaque jour, les notes pastorales
-- RESTREINTES (fiche archivée, V05-10) dont la date d'effacement est passée sont effacées, sauf celles que le pasteur
-- principal garde (legal_hold, V05-11). L'audit des notes est masqué : il garde la trace de l'effacement (quoi, quand),
-- jamais le texte. Ni anon ni authenticated : le job seulement. Règle 12 : jamais modifiée une fois fusionnée.

create function public.erase_expired_restricted_notes(p_as_of timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('erase_expired_restricted_notes', 0));
  delete from public.pastoral_notes
  where restricted and not legal_hold and erase_after is not null and erase_after <= p_as_of;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.erase_expired_restricted_notes(timestamptz) from public, anon, authenticated, service_role;

select cron.schedule('erase-restricted-notes', '20 7 * * *', 'select public.erase_expired_restricted_notes()');
