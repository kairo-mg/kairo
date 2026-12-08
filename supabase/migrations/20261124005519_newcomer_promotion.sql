-- V05-07 · Passage automatique « nouveau venu » -> « assemblée » (cahier 4.18) : 90 jours après l'arrivée
-- (memberships.joined_at) ET au moins une présence enregistrée dans cette église. Un job quotidien (pg_cron) appelle
-- promote_newcomers ; la fonction est testée sans attendre 90 jours (p_as_of).
-- Le changement passe par l'historique des statuts (V05-06) avec le motif « newcomer_90_days », sans auteur.
-- Jamais un visiteur, un enfant, ni une appartenance archivée. Ni anon ni authenticated : le job seulement.
-- Règle 12 : jamais modifiée une fois fusionnée.

create function public.promote_newcomers(p_as_of timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  -- Une relance ou deux déclenchements en même temps ne font rien de plus
  perform pg_advisory_xact_lock(hashtextextended('promote_newcomers', 0));
  perform set_config('kairo.status_reason', 'newcomer_90_days', true);

  update public.memberships m
  set status = 'assembly'
  where m.status = 'newcomer'
    and m.archived_at is null
    and m.joined_at <= p_as_of - interval '90 days'
    and exists (
      select 1 from public.attendances a
      where a.person_id = m.person_id and a.church_id = m.church_id and a.archived_at is null
        and a.recorded_at <= p_as_of
    );
  get diagnostics v_count = row_count;

  perform set_config('kairo.status_reason', '', true);
  return v_count;
end;
$$;

revoke all on function public.promote_newcomers(timestamptz) from public, anon, authenticated, service_role;

-- Chaque jour à 07 h 00 UTC (la nuit, au Canada) ; l'heure exacte n'a pas d'importance : 90 jours, pas 90 jours et 2 h
select cron.schedule('promote-newcomers', '0 7 * * *', 'select public.promote_newcomers()');
