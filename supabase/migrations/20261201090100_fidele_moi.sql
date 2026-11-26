-- Lot P2 (suite) · P2-06 · L'écran « Moi » de l'espace fidèle en UN appel (hors plan, performance).
-- Avant : trois lectures en parallèle (my_member_card, my_email_preferences, my_absence_churches), répétées à chaque
-- préchargement de l'onglet « Moi » (lot P3). Ici, un seul objet jsonb, dans les formes que rendaient ces fonctions.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Elle compose my_home_church, my_member_card,
-- my_email_preferences et my_absence_churches, qui gardent chacune leurs vérifications (fiche de la personne connectée,
-- session active, fiche non anonymisée).
--
-- null : aucune fiche de la personne connectée dans cette communauté, ou session inactive.
-- « member_card » null : une fiche sans appartenance active (l'écran s'affiche sans la carte).
-- L'ordre des préférences est celui de my_email_preferences (église d'origine d'abord, puis par nom).
create function public.fidele_moi(p_community uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_person uuid := public.current_person_id(p_community);
  v_church uuid;
  v_card jsonb;
  v_preferences jsonb;
  v_absence jsonb;
begin
  if v_person is null or not public.my_session_is_active() then
    return null;
  end if;
  select c.church_id into v_church from public.my_home_church(p_community) c;
  if v_church is not null then
    select to_jsonb(c) into v_card from public.my_member_card(v_church) c limit 1;
  end if;
  select coalesce(jsonb_agg(to_jsonb(e) - 'rang' order by e.rang), '[]'::jsonb) into v_preferences
  from (select x.*, row_number() over () as rang from public.my_email_preferences(p_community) x) e;
  select coalesce(jsonb_agg(to_jsonb(a) - 'rang' order by a.rang), '[]'::jsonb) into v_absence
  from (select x.*, row_number() over () as rang from public.my_absence_churches(p_community) x) a;

  return jsonb_build_object(
    'church_id', v_church,
    'member_card', v_card,
    'email_preferences', v_preferences,
    'absence_churches', v_absence
  );
end;
$$;

revoke all on function public.fidele_moi(uuid) from public, anon, authenticated, service_role;
grant execute on function public.fidele_moi(uuid) to authenticated;
