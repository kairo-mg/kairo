-- Lot E1 · « Ma carte » dans l'écran Présence (planche « presence ») : le fidèle montre son QR personnel à l'accueil
-- s'il ne peut pas scanner le code de l'entrée. Hors plan (fidélité à la planche).
--
-- Deux cartes possibles par appartenance, chacune avec au plus UN jeton actif :
--   - « printed » : la carte imprimée par l'accueil (V03-07, issue_member_card) ;
--   - « app » : celle de l'application, émise par la personne elle-même (my_app_member_card).
-- Émettre l'une ne révoque pas l'autre : une carte imprimée dans un portefeuille reste valable quand on ouvre « Ma
-- carte » sur un nouveau téléphone. Le pointage par carte (record_member_card_attendance) accepte les deux : il
-- cherche l'empreinte, sans regarder le type.
--
-- Le jeton (256 bits) ne sort qu'à l'émission, comme avant ; seule son empreinte reste en base. Le téléphone le garde
-- (l'application ne redemande pas une carte à chaque ouverture : un nouveau jeton seulement sur un nouvel appareil,
-- ou si la personne la renouvelle). Aucune donnée personnelle dans le QR : le jeton seulement.

alter table public.member_cards
  add column kind text not null default 'printed' check (kind in ('printed', 'app'));

drop index public.member_cards_active_idx;
create unique index member_cards_active_idx on public.member_cards (membership_id, kind) where revoked_at is null;

-- La carte imprimée : la même fonction, qui ne révoque plus que la carte IMPRIMÉE précédente
create or replace function public.issue_member_card(p_membership uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_m public.memberships; v_token text;
begin
  select * into v_m from public.memberships where id = p_membership and archived_at is null;
  if v_m.id is null or not public.has_role(v_m.church_id, array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Carte refusée' using errcode = '42501';
  end if;
  perform 1 from public.memberships where id = p_membership for update;
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  update public.member_cards set revoked_at = now()
    where membership_id = p_membership and kind = 'printed' and revoked_at is null;
  insert into public.member_cards(community_id, church_id, membership_id, token_hash, kind)
    values(v_m.community_id, v_m.church_id, v_m.id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), 'printed');
  return v_token;
end;
$$;

-- La carte de l'application : sa propre appartenance active dans CETTE église, session active. Réémettre révoque
-- la carte de l'application précédente (un téléphone perdu ne pointe plus), pas la carte imprimée.
create function public.my_app_member_card(p_church uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_community uuid; v_person uuid; v_membership uuid; v_token text;
begin
  if not public.my_session_is_active() then
    raise exception 'Session inactive' using errcode = '42501';
  end if;
  select community_id into v_community from kairo.churches where id = p_church and archived_at is null;
  v_person := public.current_person_id(v_community);
  select m.id into v_membership from public.memberships m
    where m.church_id = p_church and m.person_id = v_person and m.archived_at is null;
  if v_community is null or v_person is null or v_membership is null then
    raise exception 'Carte refusée' using errcode = '42501';
  end if;
  perform 1 from public.memberships where id = v_membership for update;
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  update public.member_cards set revoked_at = now()
    where membership_id = v_membership and kind = 'app' and revoked_at is null;
  insert into public.member_cards(community_id, church_id, membership_id, token_hash, kind)
    values(v_community, p_church, v_membership, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), 'app');
  return v_token;
end;
$$;

revoke all on function public.issue_member_card(uuid), public.my_app_member_card(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.issue_member_card(uuid), public.my_app_member_card(uuid) to authenticated;
