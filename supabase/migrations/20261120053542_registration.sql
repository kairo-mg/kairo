-- V03-02, V03-03, V03-04 · L'inscription d'un nouveau venu, après le scan du QR de l'entrée (décision 19).
--
-- Rien n'est écrit avant le consentement : le parcours garde tout dans le navigateur, puis le SERVEUR (clé secrète,
-- après avoir vérifié le cookie d'entrée signé et revalidé chaque étape) appelle register_newcomer, en une fois.
--   - church_id_by_slug(communauté, slug) : l'église du QR (le slug du cookie d'entrée). Clé secrète seulement : une
--     adresse d'église n'est jamais exposée au public ;
--   - register_newcomer(...) : la fiche (persons) et l'appartenance (memberships) : statut « newcomer » (nouveau venu)
--     ou « visitor » (de passage, son église reste la sienne), avec la VERSION du consentement et sa date (V03-04) et
--     la façon dont la personne a connu l'église. Clé secrète seulement.
-- Un courriel déjà connu (un compte, ou une fiche de cette communauté : register_newcomer rend null) : rien n'est écrit (V03-03) ; le serveur envoie un code de connexion, avec le même écran que
-- pour un nouveau compte. Journalisé par les déclencheurs d'audit de persons et memberships.
-- Règle 12 : une migration fusionnée n'est jamais modifiée.

-- Comment la personne a connu l'église (cahier 4.1), pour l'accueil et les statistiques
alter table public.memberships add column heard_from text
  check (heard_from in ('friend', 'family', 'social', 'passing_by', 'event', 'other'));

create function public.church_id_by_slug(p_community uuid, p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from kairo.churches c
  join kairo.communities co on co.id = c.community_id
  where c.community_id = p_community and c.slug = p_slug and c.archived_at is null
    and co.status = 'active' and co.archived_at is null;
$$;

create function public.register_newcomer(
  p_church uuid,
  p_user uuid,
  p_first_name text,
  p_last_name text,
  p_sex text,
  p_email text,
  p_phone text,
  p_birth_date date,
  p_heard_from text,
  p_status public.membership_status,
  p_consent_version text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_person uuid;
  v_membership uuid;
begin
  select c.community_id into v_community from kairo.churches c where c.id = p_church and c.archived_at is null;
  if v_community is null then
    raise exception 'Église inconnue ou archivée' using errcode = 'no_data_found';
  end if;
  if p_status not in ('newcomer', 'visitor') then
    raise exception 'Une inscription crée un nouveau venu ou un visiteur' using errcode = 'check_violation';
  end if;
  if coalesce(btrim(p_consent_version), '') = '' then
    raise exception 'Pas de fiche sans consentement' using errcode = 'check_violation';
  end if;
  if p_email is null and p_phone is null then
    raise exception 'Un courriel ou un téléphone' using errcode = 'check_violation';
  end if;
  -- Moins de 14 ans : l'inscription passe par un parent (V03-05), jamais seule
  if p_birth_date is not null and p_birth_date > (current_date - interval '14 years') then
    raise exception 'Un enfant de moins de 14 ans est inscrit par un parent' using errcode = 'check_violation';
  end if;

  -- Une fiche de cette communauté a déjà ce courriel (compte créé, invitation en attente, fiche saisie par l'accueil) :
  -- rien n'est écrit, et le serveur répond comme pour une nouvelle fiche (V03-03, cahier 4.13). Jamais de doublon.
  if p_email is not null and exists (
    select 1 from public.persons p
    where p.community_id = v_community and p.email = lower(btrim(p_email))
  ) then
    return null;
  end if;

  insert into public.persons (community_id, user_id, first_name, last_name, sex, email, phone, birth_date)
  values (v_community, p_user, btrim(p_first_name), btrim(p_last_name), p_sex, lower(btrim(p_email)),
          nullif(btrim(p_phone), ''), p_birth_date)
  returning id into v_person;

  insert into public.memberships (
    community_id, church_id, person_id, status, is_home_church, consent_version, consent_at, heard_from
  ) values (
    v_community, p_church, v_person, p_status, p_status = 'newcomer', btrim(p_consent_version), now(), p_heard_from
  ) returning id into v_membership;
  return v_membership;
end;
$$;

revoke all on function public.church_id_by_slug(uuid, text) from public, anon, authenticated, service_role;
revoke all on function public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text)
  from public, anon, authenticated, service_role;
grant execute on function public.church_id_by_slug(uuid, text) to service_role;
grant execute on function public.register_newcomer(uuid, uuid, text, text, text, text, text, date, text, public.membership_status, text)
  to service_role;
