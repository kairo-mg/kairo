-- V05-14 (préparatoire, cahier 4.14) · À 18 ans, un « enfant » inscrit par un parent quitte ce statut : il passe à
-- « assemblée » (il fréquente l'église ; devenir membre suit ensuite le parcours, V05-08). Motif « adult_18 » dans
-- l'historique (V05-06), sans auteur. Il reste rattaché au foyer et sans compte : l'invitation du jeune à ouvrir son
-- propre compte (passage à l'autonomie) est prévue en 2027.
-- Job quotidien (pg_cron), testable avec p_as_of. Ni anon ni authenticated. Règle 12 : jamais modifiée une fois fusionnée.

create function public.promote_adults(p_as_of timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('promote_adults', 0));
  perform set_config('kairo.status_reason', 'adult_18', true);
  update public.memberships m
  set status = 'assembly'
  from public.persons p
  where p.id = m.person_id
    and m.status = 'child' and m.archived_at is null
    and p.birth_date is not null
    and p.birth_date <= (p_as_of::date - interval '18 years')::date;
  get diagnostics v_count = row_count;
  perform set_config('kairo.status_reason', '', true);
  return v_count;
end;
$$;

revoke all on function public.promote_adults(timestamptz) from public, anon, authenticated, service_role;

select cron.schedule('promote-adults', '10 7 * * *', 'select public.promote_adults()');
