-- Lot D3 · La liste des fidèles fidèle à la planche v1.6 (hors plan, fidélité) : les colonnes « Dernière présence » et
-- « Suivi », pour chaque appartenance de l'église ACTIVE, en UN appel (règle des lots P : pas une requête par ligne).
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau.
--   - La dernière présence vient de attendances, lue par la RLS de la personne connectée (attendances_read : module
--     Présences actif, et l'accueil, le pasteur, le responsable du foyer ou la personne elle-même) ; sans droit, rien.
--   - L'état du suivi vient de follow_up_list (pasteur et responsable de tribu, sur LEUR périmètre) ; pour un autre
--     rôle, la fonction le refuse : la colonne reste vide, la liste n'échoue pas.
-- Seulement les appartenances que la personne connectée peut lire (memberships, RLS). Dates en UTC.
create function public.admin_people_activity(p_church uuid)
returns table (membership_id uuid, last_seen_at timestamptz, follow_up text)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_follow jsonb := '{}'::jsonb;
begin
  if not public.my_session_is_active() then
    return;
  end if;
  begin
    select coalesce(jsonb_object_agg(f.membership_id, f.state), '{}'::jsonb) into v_follow
    from public.follow_up_list(p_church) f;
  exception when insufficient_privilege then
    v_follow := '{}'::jsonb;
  end;

  return query
    select m.id,
           (select max(s.starts_at)
            from public.attendances a
            join public.services s on s.id = a.service_id and s.church_id = a.church_id
            where a.church_id = m.church_id and a.person_id = m.person_id and a.archived_at is null),
           v_follow ->> m.id::text
    from public.memberships m
    where m.church_id = p_church;
end;
$$;

revoke all on function public.admin_people_activity(uuid) from public, anon, authenticated, service_role;
grant execute on function public.admin_people_activity(uuid) to authenticated;

-- La dernière présence d'une personne dans une église : sans cet index, chaque ligne parcourt les présences de l'église
create index if not exists attendances_church_person on public.attendances (church_id, person_id) where archived_at is null;
