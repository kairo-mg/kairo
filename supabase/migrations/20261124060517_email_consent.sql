-- V06-08 · Consentement aux courriels d'annonces et lien de désabonnement (cahier 6.8, LCAP : Loi canadienne
-- anti-pourriel). Une église n'envoie un courriel d'annonce qu'à une personne qui l'a accepté, et chaque courriel porte
-- un lien de désabonnement qui fonctionne SANS se connecter.
--
--   memberships.email_announcements : le consentement, par église (on peut accepter les annonces d'une église et pas
--     d'une autre), faux par défaut ; email_announcements_changed_at : sa date. Chaque changement est journalisé par
--     l'audit des appartenances (la preuve du consentement : qui, quand, par quel moyen).
--   set_my_email_announcements(église, oui/non) : la personne elle-même, pour SON appartenance active, si elle a un
--     courriel. my_email_preferences(communauté) : ses églises et son choix pour chacune (l'écran « Moi »).
--   Le lien de désabonnement : « <appartenance>.<signature> ». La signature est un HMAC-SHA256 calculé PAR LA BASE avec une
--     clé aléatoire propre à chaque base (local, préproduction, production), rangée dans le schéma private, qu'aucun
--     rôle de l'API ne peut lire. Aucun secret à configurer dans Vercel, rien à stocker par lien.
--     email_unsubscribe_token(appartenance) : réservé à la clé secrète (l'envoi des courriels, lot 21).
--     unsubscribe_email_announcements(jeton) : appelable SANS connexion (anon) ; ne fait qu'une chose, retirer ce
--       consentement, et seulement avec une signature valable. Réponse : le nom de l'église, ou rien.
-- Règle 12 : jamais modifiée une fois fusionnée.

alter table public.memberships add column email_announcements boolean not null default false;
alter table public.memberships add column email_announcements_changed_at timestamptz;

-- La clé de signature des liens, propre à cette base
create schema if not exists private;
revoke all on schema private from public, anon, authenticated, service_role;
create table private.signing_keys (
  name text primary key,
  key bytea not null check (length(key) >= 32),
  created_at timestamptz not null default now()
);
revoke all on private.signing_keys from public, anon, authenticated, service_role;
insert into private.signing_keys (name, key) values ('email_unsubscribe', extensions.gen_random_bytes(32));

create function public.email_unsubscribe_token(p_membership uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p_membership::text || '.' || rtrim(translate(encode(
    extensions.hmac(convert_to('desabonnement:' || p_membership::text, 'UTF8'), k.key, 'sha256'), 'base64'),
    '+/', '-_'), '=')
  from private.signing_keys k where k.name = 'email_unsubscribe';
$$;

create function public.unsubscribe_email_announcements(p_token text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership uuid;
  v_church_name text;
begin
  if p_token is null or p_token !~ '^[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$' then
    return null;
  end if;
  begin
    v_membership := split_part(p_token, '.', 1)::uuid;
  exception when invalid_text_representation then
    return null;
  end;
  -- Comparaison de deux empreintes de même longueur : le temps ne dépend pas d'un préfixe juste
  if extensions.digest(public.email_unsubscribe_token(v_membership), 'sha256')
     <> extensions.digest(p_token, 'sha256') then
    return null;
  end if;
  update public.memberships set email_announcements = false, email_announcements_changed_at = now()
  where id = v_membership and email_announcements;
  select c.name into v_church_name
  from public.memberships m join kairo.churches c on c.id = m.church_id where m.id = v_membership;
  return v_church_name;
end;
$$;

create function public.set_my_email_announcements(p_church uuid, p_consent boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
begin
  select m.* into v_membership from public.memberships m
  where m.church_id = p_church and m.archived_at is null
    and m.person_id = public.current_person_id(m.community_id);
  if v_membership.id is null then
    raise exception 'Aucune appartenance active dans cette église' using errcode = 'insufficient_privilege';
  end if;
  if coalesce(p_consent, false)
     and not exists (select 1 from public.persons p where p.id = v_membership.person_id and p.email is not null) then
    raise exception 'Un courriel est nécessaire pour recevoir les annonces' using errcode = 'check_violation';
  end if;
  update public.memberships
  set email_announcements = coalesce(p_consent, false), email_announcements_changed_at = now()
  where id = v_membership.id and email_announcements is distinct from coalesce(p_consent, false);
end;
$$;

-- Ses églises et son choix pour chacune (l'écran « Moi ») : la sienne seulement
create function public.my_email_preferences(p_community uuid)
returns table (church_id uuid, church_name text, email_announcements boolean, has_email boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name, m.email_announcements, p.email is not null
  from public.memberships m
  join public.persons p on p.id = m.person_id
  join kairo.churches c on c.id = m.church_id and c.archived_at is null
  where m.community_id = p_community and m.archived_at is null
    and m.person_id = public.current_person_id(p_community)
  order by m.is_home_church desc, c.name;
$$;

revoke all on function public.email_unsubscribe_token(uuid), public.unsubscribe_email_announcements(text),
  public.set_my_email_announcements(uuid, boolean), public.my_email_preferences(uuid) from public, anon, authenticated, service_role;
grant execute on function public.email_unsubscribe_token(uuid) to service_role;
grant execute on function public.unsubscribe_email_announcements(text) to anon, authenticated;
grant execute on function public.set_my_email_announcements(uuid, boolean), public.my_email_preferences(uuid) to authenticated;
