-- V05-11 · Supprimer une fiche à la demande de la personne (Loi 25, cahier 4.19, décision 16 : « la suppression
-- anonymise »). Une procédure en étapes, dans UNE transaction : tout réussit, ou rien ne change.
--
--   set_pastoral_note_legal_hold(note, garder) : le PASTEUR PRINCIPAL (aal2) décide de garder une note pour une raison
--     sérieuse (obligation légale, dossier disciplinaire). Journalisé (audit masqué : le nom de la colonne, pas le texte).
--   pastoral_note_legal_holds(appartenance) : les notes gardées, pour le pasteur principal (l'écran les affiche).
--   delete_person_loi25(appartenance, confirmation) : le SUPER ADMIN de l'église (aal2), après la demande écrite de la
--     personne ; « confirmation » doit être son nom complet (vérifié ici, pas seulement dans l'écran). Refusé si la
--     personne a encore un rôle, si elle est responsable d'un foyer avec des enfants, ou si elle a une appartenance
--     active dans une AUTRE église (celle-ci doit d'abord l'archiver). Ensuite :
--       1. notes pastorales effacées, sauf celles gardées (restreintes) ; visites et appels, déclarations d'absence,
--          alertes et notifications à son sujet effacés ; cartes personnelles révoquées ;
--       2. ses appartenances archivées (« Parti »), ses groupes quittés ;
--       3. sa fiche anonymisée : « Personne » « anonyme », sans courriel, téléphone, naissance, sexe ni compte ;
--          anonymized_at posé ;
--       4. les invitations à son adresse anonymisées ;
--       5. son compte Auth supprimé, s'il ne sert à aucune autre fiche (décision 24 : un compte par cellule) ;
--       6. le journal d'audit : les VALEURS des lignes qui la décrivent (sa fiche, ou toute ligne qui contient son
--          courriel ou son téléphone) sont remplacées par { "anonymise": true }. Les lignes restent (qui, quand, quoi) :
--          c'est la trace de la suppression. Seule cette procédure peut le faire (audit_log_immutable, ci-dessous).
--     Les présences sont gardées, rattachées à la fiche anonyme : les statistiques restent justes.
--   Le courriel de confirmation est envoyé par le serveur, à l'adresse lue AVANT la suppression.
--   restore_membership (V05-10) est remplacée : une fiche supprimée ne se restaure jamais.
-- Règle 12 : jamais modifiée une fois fusionnée.

alter table public.persons add column anonymized_at timestamptz;

-- ---------------------------------------------------------------------------
-- 1. Le journal reste immuable, sauf l'effacement des valeurs par la procédure Loi 25
-- ---------------------------------------------------------------------------
create or replace function public.audit_log_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Seule exception : une mise à jour qui REMPLACE les valeurs par le marqueur d'anonymisation, sans rien changer
  -- d'autre, pendant la procédure Loi 25 (drapeau de transaction posé par delete_person_loi25). Personne d'autre n'a
  -- le droit d'écrire dans audit_log (aucun GRANT) : le drapeau seul ne suffit pas.
  if tg_op = 'UPDATE'
     and current_setting('kairo.loi25_redaction', true) = 'on'
     and new.id = old.id and new.community_id = old.community_id
     and new.church_id is not distinct from old.church_id
     and new.actor_user_id is not distinct from old.actor_user_id
     and new.actor_person_id is not distinct from old.actor_person_id
     and new.actor_db_role = old.actor_db_role and new.table_name = old.table_name
     and new.row_id = old.row_id and new.action = old.action and new.at = old.at
     and (new.before is null or new.before = '{"anonymise": true}'::jsonb)
     and (new.after is null or new.after = '{"anonymise": true}'::jsonb)
     and new.masked then
    return new;
  end if;
  raise exception 'Le journal d''audit ne se modifie pas et ne s''efface pas (V02-06)'
    using errcode = 'insufficient_privilege';
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. La conservation légale d'une note
-- ---------------------------------------------------------------------------
create function public.set_pastoral_note_legal_hold(p_note uuid, p_hold boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church uuid;
begin
  select n.church_id into v_church from public.pastoral_notes n where n.id = p_note;
  if v_church is null or not public.is_principal_pastor(v_church) then
    raise exception 'Seul le pasteur principal garde une note' using errcode = 'insufficient_privilege';
  end if;
  update public.pastoral_notes set legal_hold = coalesce(p_hold, false) where id = p_note;
end;
$$;

create function public.pastoral_note_legal_holds(p_membership uuid)
returns table (note_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select n.id from public.pastoral_notes n
  where n.membership_id = p_membership and n.legal_hold and public.is_principal_pastor(n.church_id);
$$;

-- ---------------------------------------------------------------------------
-- 3. La suppression
-- ---------------------------------------------------------------------------
create function public.normalize_full_name(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$ select lower(regexp_replace(btrim(coalesce(p_text, '')), '\s+', ' ', 'g')) $$;

create function public.delete_person_loi25(p_membership uuid, p_confirmation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
  v_person public.persons;
  v_memberships uuid[];
  v_marker constant jsonb := '{"anonymise": true}'::jsonb;
begin
  select * into v_membership from public.memberships where id = p_membership;
  if v_membership.id is null
     or not public.has_role(v_membership.church_id, array['super_admin']::public.app_role[]) then
    raise exception 'Seul le super admin de l''église supprime une fiche' using errcode = 'insufficient_privilege';
  end if;
  select * into v_person from public.persons where id = v_membership.person_id;
  if v_person.anonymized_at is not null then
    raise exception 'Cette fiche est déjà supprimée' using errcode = 'check_violation';
  end if;
  if public.normalize_full_name(p_confirmation)
     <> public.normalize_full_name(v_person.first_name || ' ' || v_person.last_name) then
    raise exception 'La confirmation ne correspond pas au nom de la personne' using errcode = 'check_violation';
  end if;

  select array_agg(m.id) into v_memberships from public.memberships m where m.person_id = v_person.id;

  if exists (select 1 from public.member_roles r where r.membership_id = any (v_memberships) and r.archived_at is null) then
    raise exception 'Cette personne a encore un rôle : le lui retirer d''abord' using errcode = 'foreign_key_violation';
  end if;
  if exists (
    select 1 from public.households h
    join public.household_members hm on hm.household_id = h.id and hm.relation = 'child' and hm.archived_at is null
    where h.responsible_person_id = v_person.id and h.archived_at is null
  ) then
    raise exception 'Cette personne est responsable d''un foyer avec des enfants' using errcode = 'foreign_key_violation';
  end if;
  if exists (
    select 1 from public.memberships m
    where m.person_id = v_person.id and m.church_id <> v_membership.church_id and m.archived_at is null
  ) then
    raise exception 'Cette personne appartient encore à une autre église' using errcode = 'foreign_key_violation';
  end if;

  -- 1. Données de suivi : effacées, sauf les notes gardées par le pasteur principal
  delete from public.pastoral_notes where membership_id = any (v_memberships) and not legal_hold;
  update public.pastoral_notes set restricted = true where membership_id = any (v_memberships) and legal_hold;
  delete from public.pastoral_visits where membership_id = any (v_memberships);
  delete from public.absence_notices where membership_id = any (v_memberships);
  -- Les notifications et alertes à son sujet, et celles qu'elle a reçues (si elle a été responsable)
  delete from public.notifications n
  where n.person_id = v_person.id
     or n.absence_alert_id in (select a.id from public.absence_alerts a where a.membership_id = any (v_memberships));
  delete from public.absence_alerts where membership_id = any (v_memberships) or for_person_id = v_person.id;
  update public.member_cards set revoked_at = now() where membership_id = any (v_memberships) and revoked_at is null;

  -- 2. Appartenances archivées, groupes quittés
  perform set_config('kairo.status_reason', 'archive', true);
  update public.memberships set status = 'left', archived_at = now(), heard_from = null
  where id = any (v_memberships) and archived_at is null;
  update public.memberships set heard_from = null where id = any (v_memberships);
  perform set_config('kairo.status_reason', '', true);
  update public.group_members set status = 'left', decided_at = now()
  where membership_id = any (v_memberships) and status in ('pending', 'active');

  -- 3. La fiche anonyme
  update public.persons
  set first_name = 'Personne', last_name = 'anonyme', email = null, phone = null, birth_date = null, sex = null,
      user_id = null, anonymized_at = now()
  where id = v_person.id;

  -- 4. Les invitations à son adresse
  if v_person.email is not null then
    update public.invitations
    set email = 'supprime-' || left(replace(id::text, '-', ''), 12) || '@anonyme.invalid',
        first_name = 'Personne', last_name = 'anonyme'
    where email = v_person.email and community_id = v_person.community_id;
    update public.member_invitations
    set email = 'supprime-' || left(replace(id::text, '-', ''), 12) || '@anonyme.invalid'
    where email = v_person.email and community_id = v_person.community_id;
  end if;

  -- 5. Le compte, s'il ne sert à aucune autre fiche (une autre communauté de la même cellule)
  if v_person.user_id is not null
     and not exists (select 1 from public.persons p where p.user_id = v_person.user_id) then
    delete from auth.users where id = v_person.user_id;
  end if;

  -- 6. Le journal : les valeurs qui la décrivent sont effacées, la trace reste
  perform set_config('kairo.loi25_redaction', 'on', true);
  update public.audit_log a
  set before = case when a.before is null then null else v_marker end,
      after = case when a.after is null then null else v_marker end,
      masked = true
  where a.community_id = v_person.community_id
    and (a.before is not null or a.after is not null)
    and (a.before is distinct from v_marker or a.after is distinct from v_marker)
    and (
      (a.table_name = 'persons' and a.row_id = v_person.id)
      or (v_person.email is not null and (a.before::text ilike '%' || v_person.email || '%'
                                          or a.after::text ilike '%' || v_person.email || '%'))
      or (v_person.phone is not null and (a.before::text like '%' || v_person.phone || '%'
                                          or a.after::text like '%' || v_person.phone || '%'))
    );
  perform set_config('kairo.loi25_redaction', '', true);
end;
$$;

-- Une fiche supprimée (anonymisée) ne se restaure jamais : restore_membership (V05-10) le refuse désormais
create or replace function public.restore_membership(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
  v_previous public.membership_status;
begin
  select * into v_membership from public.memberships where id = p_membership and archived_at is not null;
  if v_membership.id is null
     or not public.has_role(v_membership.church_id, array['pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Seuls le pasteur et le super admin restaurent une fiche' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.persons p where p.id = v_membership.person_id and p.anonymized_at is not null) then
    raise exception 'Une fiche supprimée (Loi 25) ne se restaure pas' using errcode = 'check_violation';
  end if;

  select h.old_status into v_previous
  from public.membership_status_history h
  where h.membership_id = p_membership and h.reason = 'archive'
  order by h.changed_at desc
  limit 1;

  perform set_config('kairo.status_reason', 'restore', true);
  update public.memberships
  set status = coalesce(v_previous, 'assembly'), archived_at = null
  where id = p_membership;
  perform set_config('kairo.status_reason', '', true);

  update public.pastoral_notes
  set restricted = false, erase_after = null
  where membership_id = p_membership and restricted and not legal_hold and erase_after > now();
end;
$$;

revoke all on function public.set_pastoral_note_legal_hold(uuid, boolean), public.pastoral_note_legal_holds(uuid),
  public.normalize_full_name(text), public.delete_person_loi25(uuid, text)
  from public, anon, authenticated, service_role;
grant execute on function public.set_pastoral_note_legal_hold(uuid, boolean), public.pastoral_note_legal_holds(uuid),
  public.delete_person_loi25(uuid, text)
  to authenticated;
