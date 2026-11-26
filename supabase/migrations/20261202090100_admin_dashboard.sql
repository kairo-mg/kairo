-- Lot P6 · Le tableau de bord de l'administration en UN appel (hors plan, performance).
-- Avant : sept lectures en parallèle (dashboard_kpis, dashboard_tribes, dashboard_weekly_presence, dashboard_monthly,
-- service_types, tribes, dashboard_todo), puis donation_totals dans une deuxième étape : 350 à 470 ms CHACUNE en
-- médiane en préproduction (26 novembre 2026), des rafales qui saturent l'offre Free. Ici, un seul objet jsonb, avec
-- LES MÊMES CHIFFRES : la fonction compose les fonctions du lot 30 et du lot 31 sans rien recalculer.
-- « À faire cette semaine » (dashboard_todo) n'y est pas : le gabarit le lit déjà pour la pastille du menu, et la page
-- reprend cette même lecture (lib/admin/a-faire.ts), au lieu d'en faire une deuxième.
--
-- SECURITY INVOKER : la fonction ne donne AUCUN droit nouveau. Les fonctions composées gardent chacune leurs
-- vérifications (private.can_read_dashboard : pasteur ou super admin, aal2, session active, module Présences ;
-- can_read_donations pour les dons) ; les listes des tribus et des types de culte passent par la RLS.
-- null : pas le droit de lire le tableau de bord (la page n'affiche alors que des cases « sans donnée »).
-- L'ordre de chaque liste est celui de la fonction qui la rend (with ordinality).
-- Une tribu inconnue dans l'adresse : indicateurs et séries à null (comme avant, où ces lectures étaient refusées),
-- mais les listes et la présence par tribu restent.
--
-- Mesure (explain analyze, base locale, 300 fiches et 2 ans de cultes fictifs par église, 42 000 présences) : les
-- lectures séparées prennent ensemble environ 50 ms dans Postgres, admin_dashboard 51 à 63 ms. Le calcul est le même ;
-- le gain est d'un aller-retour au lieu de huit. Essayé et écarté : regrouper la vue private.service_attendance_stats
-- par church_id (Postgres poussait déjà le filtre de l'église sous le regroupement : même plan, même durée).
create function public.admin_dashboard(p_church uuid, p_period text default 'month', p_tribe uuid default null,
  p_service_type uuid default null, p_as_of timestamptz default now())
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tribe_ok boolean;
  v_kpis jsonb;
  v_categories jsonb;
  v_weekly jsonb;
  v_monthly jsonb;
begin
  -- Les mêmes conditions que private.can_read_dashboard (non exécutable par une session : schéma privé)
  if not (public.has_module(p_church, 'presences') and public.my_session_is_active()
          and public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[])) then
    return null;
  end if;
  v_tribe_ok := p_tribe is null
    or exists (select 1 from public.tribes t where t.id = p_tribe and t.church_id = p_church);

  if v_tribe_ok then
    select to_jsonb(k) into v_kpis
    from public.dashboard_kpis(p_church, p_period, p_tribe, p_service_type, p_as_of) k;
    -- Les dons par catégorie de la période, seulement pour qui lit leurs totaux (même règle que la page avant)
    if v_kpis is not null and v_kpis ->> 'donations_cents' is not null then
      select coalesce(jsonb_agg(to_jsonb(d) - 'ordinality' order by d.ordinality), '[]'::jsonb) into v_categories
      from public.donation_totals(p_church, (v_kpis ->> 'period_from')::date, (v_kpis ->> 'period_to')::date)
        with ordinality d;
    end if;
    select coalesce(jsonb_agg(to_jsonb(w) - 'ordinality' order by w.ordinality), '[]'::jsonb) into v_weekly
    from public.dashboard_weekly_presence(p_church, p_tribe, p_service_type, p_as_of) with ordinality w;
    select coalesce(jsonb_agg(to_jsonb(m) - 'ordinality' order by m.ordinality), '[]'::jsonb) into v_monthly
    from public.dashboard_monthly(p_church, p_tribe, p_as_of) with ordinality m;
  end if;

  return jsonb_build_object(
    'kpis', v_kpis,
    'donation_categories', v_categories,
    'tribes', (select coalesce(jsonb_agg(to_jsonb(t) - 'ordinality' order by t.ordinality), '[]'::jsonb)
               from public.dashboard_tribes(p_church, p_service_type, p_as_of) with ordinality t),
    'weekly', v_weekly,
    'monthly', v_monthly,
    'tribe_options', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name, t.id),
                               '[]'::jsonb)
                      from public.tribes t where t.church_id = p_church and t.archived_at is null),
    'service_type_options', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name)
                                      order by s.name, s.id), '[]'::jsonb)
                             from public.service_types s where s.church_id = p_church and s.archived_at is null)
  );
end;
$$;

revoke all on function public.admin_dashboard(uuid, text, uuid, uuid, timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_dashboard(uuid, text, uuid, uuid, timestamptz) to authenticated;
