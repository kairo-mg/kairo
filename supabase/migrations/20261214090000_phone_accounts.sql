-- Décision 35 · Un espace fidèle avec un téléphone seulement, et un mot de passe avec son courriel OU son téléphone.
--
-- Sans service de SMS, Supabase ne connecte pas par téléphone (fournisseur « Phone » désactivé). Le compte d'une
-- personne inscrite avec un téléphone seulement porte donc :
--   - son numéro, au format international sans « + » (auth.users.phone, unique) ;
--   - une adresse INTERNE, jamais écrite à personne : <uuid>@sans-courriel.invalid (« .invalid » est un domaine réservé,
--     aucun courriel n'y part). Elle sert seulement à ouvrir la session côté serveur.
-- La connexion par téléphone passe par le serveur : le numéro donne le compte (login_email_for_phone, clé secrète
-- SEULEMENT), puis le mot de passe est vérifié par Supabase Auth, comme pour un courriel.

-- ---------------------------------------------------------------------------
-- 1. Un numéro au format international (chiffres seulement, sans « + »), d'après le pays de l'église.
--    « +1 450 555-0142 », « 001 450 555 0142 » et, au Canada, « (450) 555-0142 » donnent tous 14505550142.
--    Sans indicatif écrit et pour un pays inconnu : null (on ne devine pas).
-- ---------------------------------------------------------------------------
create function public.normalize_phone(p_phone text, p_country text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_brut text := btrim(coalesce(p_phone, ''));
  v_chiffres text := regexp_replace(v_brut, '[^0-9]', '', 'g');
  v_indicatif text;
begin
  if v_chiffres = '' then
    return null;
  end if;
  if left(v_brut, 1) = '+' then
    null;
  elsif left(v_chiffres, 2) = '00' then
    v_chiffres := substr(v_chiffres, 3);
  else
    v_indicatif := case upper(coalesce(p_country, ''))
      when 'CA' then '1' when 'US' then '1' when 'HT' then '509'
      when 'FR' then '33' when 'BE' then '32' when 'CH' then '41' when 'LU' then '352'
      when 'CI' then '225' when 'SN' then '221' when 'CM' then '237' when 'CD' then '243' when 'CG' then '242'
      when 'BJ' then '229' when 'TG' then '228' when 'BF' then '226' when 'ML' then '223' when 'GA' then '241'
      when 'GN' then '224' when 'NE' then '227' when 'MG' then '261' when 'RW' then '250' when 'BI' then '257'
      else null end;
    if v_indicatif is null then
      return null;
    end if;
    if v_indicatif = '1' then
      -- Amérique du Nord : 10 chiffres, ou 11 si le « 1 » est déjà écrit
      if length(v_chiffres) = 11 and left(v_chiffres, 1) = '1' then
        v_chiffres := substr(v_chiffres, 2);
      end if;
    elsif v_indicatif <> '225' and left(v_chiffres, 1) = '0' then
      -- Le 0 national (06… en France) disparaît ; en Côte d'Ivoire, il fait partie du numéro (10 chiffres)
      v_chiffres := substr(v_chiffres, 2);
    end if;
    v_chiffres := v_indicatif || v_chiffres;
  end if;
  -- Un numéro international a de 8 à 15 chiffres (E.164)
  if length(v_chiffres) < 8 or length(v_chiffres) > 15 then
    return null;
  end if;
  return v_chiffres;
end;
$$;

revoke all on function public.normalize_phone(text, text) from public, anon, authenticated, service_role;
grant execute on function public.normalize_phone(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. À l'inscription : le numéro normalisé selon le pays de CETTE église, et le compte qui le porte déjà (s'il existe).
--    Clé secrète SEULEMENT (l'inscription est faite par le serveur, après le cookie du QR tournant).
-- ---------------------------------------------------------------------------
create function public.phone_account_for_church(p_church uuid, p_phone text)
returns table (phone text, user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  with n as (
    select public.normalize_phone(p_phone, c.country) as phone
    from kairo.churches c where c.id = p_church and c.archived_at is null
  )
  select n.phone, (select u.id from auth.users u where u.phone = n.phone limit 1)
  from n;
$$;

revoke all on function public.phone_account_for_church(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.phone_account_for_church(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. À la connexion par téléphone : l'adresse du compte de ce numéro, s'il a une fiche dans CETTE communauté.
--    Le numéro est essayé avec le pays de chaque église de la communauté. Clé secrète SEULEMENT : ni le compte ni
--    l'adresse ne sortent du serveur, la réponse au navigateur est la même qu'un numéro soit connu ou non.
-- ---------------------------------------------------------------------------
create function public.login_email_for_phone(p_community uuid, p_phone text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select u.email
  from (
    select distinct public.normalize_phone(p_phone, c.country) as phone
    from kairo.churches c
    where c.community_id = p_community and c.archived_at is null
  ) n
  join auth.users u on u.phone = n.phone
  where n.phone is not null
    and u.email is not null and u.email <> ''
    and exists (
      select 1 from public.persons p
      where p.user_id = u.id and p.community_id = p_community and p.anonymized_at is null
    )
  limit 1;
$$;

revoke all on function public.login_email_for_phone(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.login_email_for_phone(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. A-t-on choisi un mot de passe ? Un compte ouvert directement à l'inscription a un mot de passe PROVISOIRE (long,
--    aléatoire, jamais montré : il sert seulement à ouvrir la session sans toucher aux codes par courriel). Il est
--    marqué dans app_metadata (la personne ne peut pas l'écrire). Le premier mot de passe se crée sans l'ancien ;
--    ensuite, le changer demande l'ancien. La personne connectée ne lit que son propre état.
-- ---------------------------------------------------------------------------
create function public.my_password_state()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when coalesce(u.encrypted_password, '') <> ''
      and coalesce(u.raw_app_meta_data ->> 'mot_de_passe_provisoire', 'false') <> 'true'
      then 'choisi'
    else 'aucun'
  end
  from auth.users u
  where u.id = auth.uid();
$$;

revoke all on function public.my_password_state() from public, anon, authenticated, service_role;
grant execute on function public.my_password_state() to authenticated;

-- ---------------------------------------------------------------------------
-- 4 bis. Changer un mot de passe CHOISI demande l'ancien : le serveur le vérifie ici (bcrypt, comme Supabase Auth), sans
--        ouvrir de session de plus. Clé secrète SEULEMENT, après le blocage par essais de l'application (5 essais
--        faux en 15 minutes) : jamais ouverte au navigateur, où elle permettrait de deviner un mot de passe sans limite.
-- ---------------------------------------------------------------------------
create function public.verify_user_password(p_user uuid, p_password text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
    from auth.users u
    where u.id = p_user and coalesce(u.encrypted_password, '') <> ''
  ), false);
$$;

revoke all on function public.verify_user_password(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.verify_user_password(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 5. L'accueil peut AJOUTER un courriel à la fiche d'une personne inscrite avec un téléphone seulement (son compte n'a
--    que l'adresse interne). Le serveur reporte ensuite ce courriel sur le compte, à confirmer par un code. Tout autre
--    changement du courriel d'un compte reste refusé : la personne le change elle-même (« Moi », V06-26).
--    Même fonction qu'en 20261206090000, avec cette seule exception.
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_person(
  p_church uuid,
  p_membership uuid,
  p_first_name text,
  p_last_name text,
  p_phone text,
  p_email text,
  p_private boolean default false,
  p_sex text default null,
  p_birth_date date default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_m public.memberships;
  v_p public.persons;
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
begin
  if not public.my_session_is_active()
    or not public.has_role(p_church, array['welcome', 'pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_private and not public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[]) then
    raise exception 'Réservé au pasteur et au super admin' using errcode = '42501';
  end if;
  select * into v_m from public.memberships where id = p_membership and church_id = p_church and archived_at is null;
  if v_m.id is null then
    raise exception 'Fiche indisponible' using errcode = '42501';
  end if;
  select * into v_p from public.persons where id = v_m.person_id for update;
  if v_p.anonymized_at is not null then
    raise exception 'Fiche indisponible' using errcode = '42501';
  end if;
  if p_private and p_birth_date is not null and p_birth_date > current_date then
    raise exception 'Date de naissance invalide' using errcode = '23514';
  end if;
  -- Le courriel d'un compte : la personne le change elle-même (« Moi », V06-26). Exception (décision 35) : AJOUTER un
  -- courriel à un compte créé avec un téléphone seulement (fiche sans courriel, adresse interne du compte).
  if v_p.user_id is not null and v_email is distinct from v_p.email and not (
    v_p.email is null and v_email is not null and exists (
      select 1 from auth.users u where u.id = v_p.user_id and u.email like '%@sans-courriel.invalid'
    )
  ) then
    raise exception 'Courriel lié à un compte' using errcode = '23503';
  end if;
  -- Un courriel désigne une seule personne de la communauté (l'inscription s'y fie, décision 28)
  if v_email is not null and v_email is distinct from v_p.email and exists (
    select 1 from public.persons o
    where o.community_id = v_p.community_id and o.id <> v_p.id and o.email = v_email and o.anonymized_at is null
  ) then
    raise exception 'Courriel déjà utilisé' using errcode = '23505';
  end if;

  -- Les contraintes de la table vérifient le reste (longueurs, forme du courriel, sexe)
  update public.persons set
    first_name = btrim(p_first_name),
    last_name = btrim(p_last_name),
    phone = v_phone,
    email = v_email,
    sex = case when p_private then p_sex else sex end,
    birth_date = case when p_private then p_birth_date else birth_date end
  where id = v_p.id;
end;
$$;
