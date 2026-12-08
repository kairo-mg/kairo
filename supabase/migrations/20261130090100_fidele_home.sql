-- Lot P2 · P2-03 · L'accueil de l'espace fidèle en UN appel (hors plan, performance).
-- Avant : la fiche, puis l'église, puis huit lectures en parallèle, puis deux autres (plateformes du direct, prochain
-- programme en deux étapes) : quatre à cinq allers-retours à la suite. Ici, un seul objet jsonb avec tout ce que
-- l'accueil affiche.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Elle compose les fonctions existantes, qui gardent
-- chacune leurs vérifications (my_home_church, verse_of_the_day, my_notifications, my_streak, current_live_session,
-- my_messages, my_saved_items, has_module), et ses lectures directes (services, group_members, tribes, departments,
-- live_platforms, persons) passent par la RLS de la personne connectée, comme les lectures de la page avant elle.
--
-- null : aucune fiche de la personne connectée dans cette communauté, ou session inactive (la page renvoie vers la
-- connexion).
-- « church » null : une fiche sans appartenance active (l'accueil s'affiche, sans les blocs de l'église).
create function public.fidele_home(p_community uuid, p_at timestamptz default now())
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id(p_community);
  v_first_name text;
  -- Des variables simples (et non des « record ») : sans église, elles restent nulles au lieu de lever une erreur
  v_church uuid;
  v_membership uuid;
  v_church_name text;
  v_timezone text;
  v_verse_reference text;
  v_verse_text text;
  v_verse_day smallint;
  v_streak_weeks integer;
  v_streak_lit boolean;
  v_live_id uuid;
  v_live_platforms uuid[];
  v_next_id uuid;
  v_next_title text;
  v_next_starts timestamptz;
  v_next_ends timestamptz;
  v_next_location text;
  v_next_group text;
  v_agenda boolean := false;
  v_announcements jsonb := '[]'::jsonb;
begin
  -- Session révoquée ou expirée (V02-16) : rien, pas même le prénom
  if v_person is null or not public.my_session_is_active() then
    return null;
  end if;
  select p.first_name into v_first_name from public.persons p where p.id = v_person and p.anonymized_at is null;
  if not found then
    return null;
  end if;
  select c.church_id, c.membership_id, c.church_name, c.timezone
    into v_church, v_membership, v_church_name, v_timezone
  from public.my_home_church(p_community) c;
  if v_church is not null then
    select v.reference, v.text, v.day_of_year into v_verse_reference, v_verse_text, v_verse_day
      from public.verse_of_the_day(v_church, p_at) v limit 1;
    select s.current_weeks, s.lit into v_streak_weeks, v_streak_lit from public.my_streak(v_church, p_at) s limit 1;
    select l.id, l.platform_ids into v_live_id, v_live_platforms from public.current_live_session(v_church) l limit 1;
    v_agenda := coalesce(public.has_module(v_church, 'agenda'), false);
    -- Les trois dernières annonces de l'accueil, de SON église (même ordre que my_messages : la plus récente d'abord)
    select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'sent_at', m.sent_at,
             'target_type', m.target_type, 'target_name', m.target_name) order by m.sent_at desc, m.id), '[]'::jsonb)
      into v_announcements
    from (select * from public.my_messages(p_community, null, true) x
          where x.church_id = v_church order by x.sent_at desc, x.id limit 3) m;
    -- Le prochain programme (V06-15, même règle que programmesDuFidele) : dans les 60 jours, pas encore fini, pour toute
    -- l'église ou pour un groupe dont la personne est membre active
    if v_agenda then
      select s.id, s.title, s.starts_at, s.ends_at, s.location,
             coalesce((select t.name from public.tribes t where t.id = s.audience_id),
                      (select d.name from public.departments d where d.id = s.audience_id))
        into v_next_id, v_next_title, v_next_starts, v_next_ends, v_next_location, v_next_group
      from public.services s
      where s.church_id = v_church and s.archived_at is null
        and s.ends_at > p_at and s.starts_at < p_at + interval '60 days'
        and (s.audience = 'church' or (s.audience_id is not null and s.audience_id in (
              select g.group_id from public.group_members g
              where g.membership_id = v_membership and g.status = 'active')))
      order by s.starts_at, s.id
      limit 1;
    end if;
  end if;

  return jsonb_build_object(
    'first_name', v_first_name,
    'church', case when v_church is null then null
                   else jsonb_build_object('id', v_church, 'name', v_church_name, 'timezone', v_timezone) end,
    'verse', case when v_verse_text is null then null
                  else jsonb_build_object('reference', v_verse_reference, 'text', v_verse_text,
                                          'day_of_year', v_verse_day) end,
    'unread', (select count(*)::integer from public.my_notifications(p_community) n where n.read_at is null),
    'streak', case when v_streak_weeks is null then null
                   else jsonb_build_object('current_weeks', v_streak_weeks, 'lit', v_streak_lit) end,
    'live', case when v_live_id is null then null
                 else jsonb_build_object('id', v_live_id, 'platforms',
                   coalesce((select jsonb_agg(lp.name order by lp.position, lp.name) from public.live_platforms lp
                             where lp.id = any (v_live_platforms)), '[]'::jsonb)) end,
    'announcements', v_announcements,
    'agenda', v_agenda,
    'next_service', case when v_next_id is null then null
                         else jsonb_build_object('id', v_next_id, 'title', v_next_title, 'starts_at', v_next_starts,
                           'ends_at', v_next_ends, 'location', v_next_location,
                           'group_name', v_next_group) end,
    -- Ce qui est déjà enregistré (V06-25) : le verset du jour, le prochain programme
    'saved_verse_id', case when v_church is null or v_verse_day is null then null
                           else (select si.id from public.my_saved_items(v_church) si
                                 where si.kind = 'verse' and si.verse_day = v_verse_day limit 1) end,
    'saved_service_id', case when v_church is null or v_next_id is null then null
                             else (select si.id from public.my_saved_items(v_church) si
                                   where si.kind = 'service' and si.service_id = v_next_id limit 1) end
  );
end;
$$;

revoke all on function public.fidele_home(uuid, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.fidele_home(uuid, timestamptz) to authenticated;
