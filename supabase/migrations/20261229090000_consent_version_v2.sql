-- Consentement, version 2 (29 déc. 2026) : le texte v1 disait « Vos renseignements restent au Canada » alors que les
-- courriels (Resend, Irlande) et le suivi des erreurs (Sentry, Allemagne) passent par l'Europe (décisions 22 et 38). Le
-- nouveau texte (fr.json : fidele.inscription.consentement.v2) le dit, nomme les renseignements sensibles et demande un
-- accord exprès. Les consentements v1 déjà donnés restent tels quels, avec leur version : c'est la preuve de ce que la
-- personne a accepté.
--
-- La base accepte v1 ET v2 : entre l'application de cette migration et le déploiement de l'application, l'ancienne
-- version envoie encore v1. L'application n'envoie plus que v2 (CONSENT_VERSION, revalidé par Zod côté serveur).
-- Fonctions remplacées à l'identique, sauf le contrôle de la version. Les droits d'exécution sont conservés.

create or replace function public.create_welcome_membership(
  p_church uuid, p_first_name text, p_last_name text, p_sex text, p_consent_version text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_community uuid; v_person uuid; v_membership uuid;
begin
  if not public.has_role(p_church, array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Création refusée' using errcode = '42501';
  end if;
  if p_consent_version is null or p_consent_version not in ('v1', 'v2') then
    raise exception 'Consentement obligatoire' using errcode = '23514';
  end if;
  select community_id into strict v_community from kairo.churches where id = p_church and archived_at is null;
  insert into public.persons(community_id, first_name, last_name, sex)
    values(v_community, btrim(p_first_name), btrim(p_last_name), p_sex) returning id into v_person;
  insert into public.memberships(community_id, church_id, person_id, status, is_home_church, consent_version, consent_at)
    values(v_community, p_church, v_person, 'newcomer', true, p_consent_version, now()) returning id into v_membership;
  return v_membership;
end;
$$;

create or replace function public.submit_member_invitation(p_community uuid,p_hash text,p_first_name text,p_last_name text,p_sex text,p_birth_date date,p_heard_from text,p_status public.membership_status,p_consent_version text,p_children jsonb)
returns table(invitation_id uuid,needs_approval boolean) language plpgsql security definer set search_path='' as $$
declare v_i public.member_invitations; v_membership uuid;
begin
  select * into v_i from public.member_invitations where community_id=p_community and token_hash=p_hash and used_at is null and revoked_at is null and expires_at>now() for update;
  if v_i.id is null then raise exception 'Invitation invalide' using errcode='42501'; end if;
  if p_consent_version is null or p_consent_version not in ('v1','v2') then raise exception 'Consentement invalide' using errcode='23514'; end if;
  v_membership := public.register_newcomer(v_i.church_id,null,p_first_name,p_last_name,p_sex,v_i.email,null,p_birth_date,p_heard_from,p_status,p_consent_version,p_children);
  update public.member_invitations set used_at=now(),membership_id=v_membership,approved_at=case when not requires_approval then now() end where id=v_i.id;
  return query select v_i.id,v_i.requires_approval;
end;
$$;

-- Les demandes d'inscription par le code imprimé (décision 36)
alter table public.registration_requests drop constraint registration_requests_consent_version_check;
alter table public.registration_requests
  add constraint registration_requests_consent_version_check check (consent_version in ('v1', 'v2'));
