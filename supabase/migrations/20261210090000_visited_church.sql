-- Lot E5 · L'église visitée : après un passage dans une autre église de la communauté (V04-12, présence comptée comme
-- visiteur), le fidèle voit un mot d'accueil, la ville de cette église et ses trois prochains programmes ouverts à toute
-- l'église. Rien d'autre : ni ses membres, ni ses groupes, ni ses annonces.
-- L'église est désignée comme dans l'adresse du QR (/c/[churchSlug]) : communauté et slug.
-- Preuve exigée : la personne connectée a une présence ACTIVE dans cette église depuis moins de 24 heures (le scan
-- qu'elle vient de faire). Sans elle, la base refuse : on ne lit pas le programme d'une église où l'on n'est pas passé.

create function public.visited_church(p_community uuid, p_slug text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_c kairo.churches; v_person uuid;
begin
  if not public.my_session_is_active() then
    raise exception 'Session inactive' using errcode = '42501';
  end if;
  select * into v_c from kairo.churches
    where community_id = p_community and slug = p_slug and archived_at is null;
  v_person := public.current_person_id(p_community);
  if v_c.id is null or v_person is null or not exists (
    select 1 from public.attendances a
    where a.church_id = v_c.id and a.person_id = v_person and a.archived_at is null
      and a.recorded_at > now() - interval '24 hours'
  ) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'name', v_c.name,
    'city', v_c.city,
    'timezone', v_c.timezone,
    'services', coalesce((
      select jsonb_agg(jsonb_build_object('title', s.title, 'starts_at', s.starts_at, 'location', s.location)
        order by s.starts_at)
      from (
        select s.title, s.starts_at, s.location from public.services s
        where s.church_id = v_c.id and s.archived_at is null and s.audience = 'church' and s.starts_at > now()
        order by s.starts_at limit 3
      ) s
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.visited_church(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.visited_church(uuid, text) to authenticated;
