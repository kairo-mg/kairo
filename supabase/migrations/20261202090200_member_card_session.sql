-- Lot P6 · P6-03 · Pointage par carte : un appel par scan, et un appareil déconnecté à distance ne pointe plus.
-- L'action du pointage n'appelle plus que cette fonction (avant : l'église active, les rôles et la fiche d'abord, trois
-- étapes). L'église vient du cookie du sélecteur, qui ne donne AUCUN droit : tout est revérifié ici.
-- Ce qui change : my_session_is_active(). Un appareil déconnecté à distance (V02-16) garde un jeton valable jusqu'à une
-- heure ; avant, rien ne l'empêchait de pointer. Le reste est identique à 20261121060000_member_card_attendance.sql
-- (une migration déployée ne se modifie jamais : règle 12).
create or replace function public.record_member_card_attendance(p_church uuid, p_service uuid, p_token text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_person uuid;
  v_actor uuid;
  v_community uuid;
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church,array['welcome','pastor','super_admin']::public.app_role[])
    or not public.has_module(p_church,'presences') then
    raise exception 'Pointage refusé' using errcode='42501';
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Carte indisponible' using errcode='23514';
  end if;
  select s.community_id into v_community from public.services s
  where s.id=p_service and s.church_id=p_church and s.archived_at is null
    and now() between s.starts_at-interval '1 hour' and s.starts_at+interval '3 hours';
  if v_community is null then raise exception 'Culte indisponible' using errcode='23514'; end if;
  select m.person_id into v_person
  from public.member_cards card join public.memberships m on m.id=card.membership_id
  where card.community_id=v_community
    and card.revoked_at is null and m.archived_at is null
    and card.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  if v_person is null then raise exception 'Carte indisponible' using errcode='23514'; end if;
  v_actor := public.current_person_id(v_community);
  return public.insert_attendance(p_service,v_person,'member_card',v_actor);
end;
$$;
revoke all on function public.record_member_card_attendance(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.record_member_card_attendance(uuid,uuid,text) to authenticated;
