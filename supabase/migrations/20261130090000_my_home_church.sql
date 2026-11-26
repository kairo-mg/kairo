-- Lot P2 · P2-01 · L'église de la personne connectée, en UN appel (hors plan, performance).
-- Avant : la page lisait la fiche de la personne (persons), PUIS son appartenance (memberships) : deux allers-retours à
-- la suite, répétés sur chaque écran de l'espace fidèle. Ici, la fonction retrouve elle-même la personne
-- (current_person_id) et rend l'appartenance, l'église, son nom et son fuseau d'un coup.
-- Même règle qu'avant (lib/fidele.ts) : l'église d'origine, sinon la première appartenance active (la plus ancienne).
-- SECURITY DEFINER (comme my_member_card) : il faut lire kairo.churches (nom, fuseau). Ne rend JAMAIS que la ligne de
-- la personne connectée, session active, fiche non anonymisée, église et appartenance non archivées. Zéro ligne sinon.
create function public.my_home_church(p_community uuid)
returns table (person_id uuid, membership_id uuid, church_id uuid, church_name text, timezone text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, m.id, c.id, c.name, c.timezone
  from public.persons p
  join public.memberships m on m.person_id = p.id and m.community_id = p.community_id and m.archived_at is null
  join kairo.churches c on c.id = m.church_id and c.archived_at is null
  where p.community_id = p_community
    and p.id = public.current_person_id(p_community)
    and p.anonymized_at is null
    and public.my_session_is_active()
  order by m.is_home_church desc, m.joined_at asc, m.id
  limit 1;
$$;

revoke all on function public.my_home_church(uuid) from public, anon, authenticated, service_role;
grant execute on function public.my_home_church(uuid) to authenticated;
