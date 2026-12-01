-- V07-11 · Démarrage de l'église (planche v1.6, « Démarrage de l'église ») : la liste à suivre pour chaque nouvelle
-- église, du logo au premier culte pointé. Chaque étape est CALCULÉE à partir des données (rien à cocher à la main) :
--   - branding     : le logo de la communauté est posé (il vient de Kaïro, jamais de l'église) ;
--   - schedules    : cultes réguliers (séries actives) ;
--   - donation_categories : catégories de dons actives (null si le module Dons est inactif : l'étape ne paraît pas) ;
--   - tribes, departments : groupes actifs ;
--   - invitations  : responsables invités (une adresse par personne, invitations non révoquées) et combien ont activé
--                    leur compte (une invitation utilisée pour cette adresse) ;
--   - qr_checkins  : présences pointées par le QR de l'entrée. ÉCART VOULU avec la planche (« affiche QR imprimée ») :
--                    le QR de l'entrée change toutes les 30 s (V03-01) et un code fixe ne crée jamais de compte sans
--                    l'accueil ; on vérifie donc qu'il a SERVI au moins une fois ;
--   - training     : l'église de formation est ouverte (V07-12) et compte au moins une personne de plus que celle qui
--                    l'a ouverte (l'équipe d'accueil ajoutée) ;
--   - attendances  : présences enregistrées (premier culte pointé).
-- Des NOMBRES seulement, jamais un nom ni une adresse. Réservé au super admin de l'église (aal2, session active) :
-- c'est lui qui configure. SECURITY DEFINER pour compter l'église de formation et les invitations, que la RLS ne lui
-- montre pas toutes ; la vérification d'accès vient d'abord. Aucune table : rien à isoler de plus.
create function public.church_onboarding(p_church uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_training uuid;
begin
  if not (public.my_session_is_active()
          and public.has_role(p_church, array['super_admin']::public.app_role[])) then
    raise exception 'Accès refusé' using errcode = 'insufficient_privilege';
  end if;
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  -- L'église de formation de la communauté (une seule), jamais l'église elle-même
  select c.id into v_training from kairo.churches c
  where c.community_id = v_community and c.is_training and c.archived_at is null and c.id <> p_church
  limit 1;

  return jsonb_build_object(
    'branding', (select co.logo_path is not null from kairo.communities co where co.id = v_community),
    'schedules', (select count(*)::integer from public.service_schedules s
                  where s.church_id = p_church and s.archived_at is null),
    'donation_categories', case when public.has_module(p_church, 'donations') then
        (select count(*)::integer from public.donation_categories d
         where d.church_id = p_church and d.archived_at is null) end,
    'tribes', (select count(*)::integer from public.tribes t where t.church_id = p_church and t.archived_at is null),
    'departments', (select count(*)::integer from public.departments d
                    where d.church_id = p_church and d.archived_at is null),
    'invitations', (select jsonb_build_object('total', count(*)::integer,
                                              'activated', (count(*) filter (where x.utilisee))::integer)
                    from (select i.email, bool_or(i.used_at is not null) as utilisee
                          from public.invitations i
                          where i.church_id = p_church and i.revoked_at is null
                          group by i.email) x),
    'qr_checkins', (select count(*)::integer from public.attendances a
                    where a.church_id = p_church and a.archived_at is null and a.method = 'qr_screen'),
    'training', jsonb_build_object(
      'opened', v_training is not null,
      'team', case when v_training is null then 0 else
        (select count(distinct r.membership_id)::integer from public.member_roles r
         where r.church_id = v_training and r.archived_at is null) end),
    'attendances', (select count(*)::integer from public.attendances a
                    where a.church_id = p_church and a.archived_at is null)
  );
end;
$$;

revoke all on function public.church_onboarding(uuid) from public, anon, authenticated, service_role;
grant execute on function public.church_onboarding(uuid) to authenticated;
