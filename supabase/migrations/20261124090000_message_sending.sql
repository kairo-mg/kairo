-- V06-06, V06-07 · Écrire et envoyer un message de l'église (décision 13 : « audience calculée puis figée »).
--
--   private.message_audience(église, audience) : LA fonction qui calcule les destinataires. Le compteur de l'écran
--     (message_audience_count) et l'envoi (send_message) l'appellent tous les deux : ils ne peuvent pas diverger.
--     Une personne est retenue si son appartenance est active (ni archivée, ni transférée, ni partie), sa fiche non
--     anonymisée, et si elle répond à la cible (toute l'église, une tribu, un département, les responsables) et aux
--     filtres (statuts, sexe, tranche d'âge calculée à la date du jour DANS LE FUSEAU DE L'ÉGLISE). Un filtre d'âge
--     exige une date de naissance connue ; un filtre d'adultes (à partir de 18 ans) exclut toujours les enfants.
--   private.can_send_message : session active, module « Annonces » actif (règle 11), et le droit d'écrire à CE public :
--     le pasteur et le super admin à toute l'église ou à n'importe quel groupe ; un responsable de tribu à SA tribu ;
--     un responsable de département à SON département (has_role exige aal2).
--   send_message(identifiant, …) : crée le message, FIGE la liste dans message_recipients, crée les notifications de
--     l'application et met les courriels en file (seulement pour qui les a acceptés, V06-08). L'identifiant est choisi
--     par l'écran : rejouer l'envoi (double clic, réseau qui reprend) ne crée AUCUN doublon.
--   La file des courriels : claim_message_emails (prendre un lot, verrou « skip locked », consentement RELU au moment
--     de l'envoi) et finish_message_emails (noter le résultat ; trois essais au plus). Réservées à la clé secrète.
--   my_sent_messages(église) : les messages de l'auteur et l'état de leurs envois (l'écran).
-- Règle 12 : jamais modifiée une fois fusionnée.

-- ---------------------------------------------------------------------------
-- 1. L'état d'un courriel dans la file
-- ---------------------------------------------------------------------------
alter table public.message_recipients drop constraint message_recipients_email_status_check;
alter table public.message_recipients add constraint message_recipients_email_status_check
  check (email_status in ('pending', 'sending', 'sent', 'failed', 'skipped'));
alter table public.message_recipients add column email_attempts integer not null default 0
  check (email_attempts between 0 and 10);
alter table public.message_recipients add column email_claimed_at timestamptz;
alter table public.message_recipients add column email_sent_at timestamptz;
create index message_recipients_email_queue_idx on public.message_recipients (message_id, created_at)
  where email_status in ('pending', 'sending');

-- ---------------------------------------------------------------------------
-- 2. La forme de l'audience, vérifiée aussi par la base (Zod la vérifie d'abord, règle 4)
-- ---------------------------------------------------------------------------
create function private.validate_message_audience(p_church uuid, p_audience jsonb)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_type text := p_audience -> 'cible' ->> 'type';
  v_min integer;
  v_max integer;
begin
  if p_audience is null or jsonb_typeof(p_audience) <> 'object' or jsonb_typeof(p_audience -> 'cible') <> 'object'
     or exists (select 1 from jsonb_object_keys(p_audience) k where k not in ('cible', 'statuts', 'sexe', 'age'))
     or v_type is null or v_type not in ('church', 'tribe', 'department', 'leaders') then
    raise exception 'Audience invalide' using errcode = 'check_violation';
  end if;
  if v_type = 'tribe' and not exists (
       select 1 from public.tribes t
       where t.id::text = p_audience -> 'cible' ->> 'id' and t.church_id = p_church and t.archived_at is null)
     or v_type = 'department' and not exists (
       select 1 from public.departments d
       where d.id::text = p_audience -> 'cible' ->> 'id' and d.church_id = p_church and d.archived_at is null) then
    raise exception 'Groupe introuvable dans cette église' using errcode = 'check_violation';
  end if;
  if p_audience ? 'statuts' and (
       jsonb_typeof(p_audience -> 'statuts') <> 'array' or jsonb_array_length(p_audience -> 'statuts') = 0
       or exists (select 1 from jsonb_array_elements_text(p_audience -> 'statuts') s
                  where s not in (select unnest(enum_range(null::public.membership_status))::text))) then
    raise exception 'Statuts invalides' using errcode = 'check_violation';
  end if;
  if p_audience ? 'sexe' and coalesce(p_audience ->> 'sexe', '') not in ('male', 'female') then
    raise exception 'Sexe invalide' using errcode = 'check_violation';
  end if;
  if p_audience ? 'age' then
    if jsonb_typeof(p_audience -> 'age') <> 'object'
       or exists (select 1 from jsonb_object_keys(p_audience -> 'age') k where k not in ('min', 'max')) then
      raise exception 'Âge invalide' using errcode = 'check_violation';
    end if;
    begin
      v_min := (p_audience -> 'age' ->> 'min')::integer;
      v_max := (p_audience -> 'age' ->> 'max')::integer;
    exception when invalid_text_representation then
      raise exception 'Âge invalide' using errcode = 'check_violation';
    end;
    if v_min not between 0 and 120 or v_max not between 0 and 120 or v_min > v_max then
      raise exception 'Âge invalide' using errcode = 'check_violation';
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. LA fonction des destinataires (compteur et envoi)
-- ---------------------------------------------------------------------------
create function private.message_audience(p_church uuid, p_audience jsonb)
returns table (person_id uuid, membership_id uuid, has_account boolean, email_ok boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with x as (
    select p_audience -> 'cible' ->> 'type' as cible,
           p_audience -> 'cible' ->> 'id' as group_id,
           p_audience ->> 'sexe' as sexe,
           (p_audience -> 'age' ->> 'min')::integer as age_min,
           (p_audience -> 'age' ->> 'max')::integer as age_max,
           case when p_audience ? 'statuts'
             then array(select jsonb_array_elements_text(p_audience -> 'statuts')) end as statuts,
           (now() at time zone c.timezone)::date as today
    from kairo.churches c
    where c.id = p_church and c.archived_at is null
  )
  select m.person_id, m.id, p.user_id is not null, m.email_announcements and p.email is not null
  from x
  join public.memberships m on m.church_id = p_church and m.archived_at is null
    and m.status not in ('transferred', 'left')
  join public.persons p on p.id = m.person_id and p.anonymized_at is null
  where (
      x.cible = 'church'
      or (x.cible in ('tribe', 'department') and exists (
        select 1 from public.group_members g
        where g.membership_id = m.id and g.group_type = x.cible and g.group_id::text = x.group_id
          and g.status = 'active'))
      or (x.cible = 'leaders' and exists (
        select 1 from public.member_roles r
        where r.membership_id = m.id and r.archived_at is null
          and r.role in ('pastor', 'super_admin', 'tribe_leader', 'dept_leader')))
    )
    and (x.statuts is null or m.status::text = any (x.statuts))
    and (x.sexe is null or p.sex = x.sexe)
    and (
      (x.age_min is null and x.age_max is null)
      or (p.birth_date is not null
          and (x.age_min is null or p.birth_date <= (x.today - make_interval(years => x.age_min))::date)
          and (x.age_max is null or p.birth_date > (x.today - make_interval(years => x.age_max + 1))::date))
    )
    -- Décision 13 : un filtre d'adultes n'atteint jamais un enfant, même mal daté
    and (coalesce(x.age_min, 0) < 18 or m.status <> 'child');
$$;

create function private.can_send_message(p_church uuid, p_audience jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.my_session_is_active()
    and public.has_module(p_church, 'announcements')
    and (
      public.has_role(p_church, array['pastor', 'super_admin']::public.app_role[])
      -- CASE : l'identifiant n'est converti que s'il en a la forme (jamais d'erreur de conversion ici)
      or case
        when p_audience -> 'cible' ->> 'id' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then false
        when p_audience -> 'cible' ->> 'type' = 'tribe' then
          public.has_role(p_church, array['tribe_leader']::public.app_role[], (p_audience -> 'cible' ->> 'id')::uuid)
        when p_audience -> 'cible' ->> 'type' = 'department' then
          public.has_role(p_church, array['dept_leader']::public.app_role[], (p_audience -> 'cible' ->> 'id')::uuid)
        else false
      end
    );
$$;

-- ---------------------------------------------------------------------------
-- 4. Le compteur de l'écran : « 47 personnes recevront ce message »
-- ---------------------------------------------------------------------------
create function public.message_audience_count(p_church uuid, p_audience jsonb)
returns table (total integer, by_app integer, by_email integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Le droit d'abord : on ne dit rien d'un groupe à qui ne peut pas lui écrire
  if not coalesce(private.can_send_message(p_church, p_audience), false) then
    raise exception 'Envoi non autorisé à ce public' using errcode = 'insufficient_privilege';
  end if;
  perform private.validate_message_audience(p_church, p_audience);
  return query
    select count(*)::integer, (count(*) filter (where a.has_account))::integer,
           (count(*) filter (where a.email_ok))::integer
    from private.message_audience(p_church, p_audience) a;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. L'envoi : créer, figer, notifier, mettre les courriels en file
-- ---------------------------------------------------------------------------
create function public.send_message(
  p_id uuid,
  p_church uuid,
  p_title text,
  p_body text,
  p_audience jsonb,
  p_show_on_home boolean
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_community uuid;
  v_author uuid;
  v_existing public.messages;
begin
  if p_id is null or not coalesce(private.can_send_message(p_church, p_audience), false) then
    raise exception 'Envoi non autorisé à ce public' using errcode = 'insufficient_privilege';
  end if;
  perform private.validate_message_audience(p_church, p_audience);
  select c.community_id into v_community from kairo.churches c where c.id = p_church;
  v_author := public.current_person_id(v_community);

  -- Le message part en notification et par courriel, selon les choix de chacun (planche « annonces »)
  insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels,
                               show_on_home, status, sent_at)
  values (p_id, v_community, p_church, v_author, btrim(p_title), btrim(p_body), p_audience, array['app', 'email'],
          coalesce(p_show_on_home, false), 'sent', now())
  on conflict (id) do nothing;
  if not found then
    -- Rejouer : le même envoi, par le même auteur, ne change rien
    select * into v_existing from public.messages m where m.id = p_id;
    if v_existing.author_person_id is distinct from v_author or v_existing.church_id is distinct from p_church then
      raise exception 'Identifiant déjà utilisé' using errcode = 'unique_violation';
    end if;
    return (select count(*)::integer from public.message_recipients r where r.message_id = p_id);
  end if;

  -- La liste FIGÉE : ceux qui répondent aujourd'hui ; une personne qui entre dans le groupe demain ne la reçoit pas
  insert into public.message_recipients (community_id, church_id, message_id, person_id, email_status)
  select v_community, p_church, p_id, a.person_id, case when a.email_ok then 'pending' else 'skipped' end
  from private.message_audience(p_church, p_audience) a
  on conflict (message_id, person_id) do nothing;

  insert into public.notifications (community_id, church_id, person_id, kind, message_id)
  select r.community_id, r.church_id, r.person_id, 'message', r.message_id
  from public.message_recipients r
  where r.message_id = p_id
  on conflict do nothing;

  return (select count(*)::integer from public.message_recipients r where r.message_id = p_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. La file des courriels (clé secrète seulement : le serveur qui envoie)
-- ---------------------------------------------------------------------------
create function public.claim_message_emails(p_message uuid, p_limit integer default 50)
returns table (
  recipient_id uuid,
  email text,
  first_name text,
  church_name text,
  community_id uuid,
  default_locale text,
  title text,
  body text,
  unsubscribe_token text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  -- LCAP : le consentement est relu AU MOMENT de l'envoi. Un désabonnement, une adresse retirée ou une fiche archivée
  -- ou anonymisée entre-temps l'emporte : le courriel ne part pas.
  update public.message_recipients r set email_status = 'skipped', email_claimed_at = null
  where r.message_id = p_message and r.email_status in ('pending', 'sending')
    and not exists (
      select 1 from public.memberships m join public.persons p on p.id = m.person_id
      where m.person_id = r.person_id and m.church_id = r.church_id and m.archived_at is null
        and m.email_announcements and p.email is not null and p.anonymized_at is null);
  -- Trois essais au plus : un envoi resté « en cours » trop longtemps après le troisième est un échec
  update public.message_recipients r set email_status = 'failed', email_claimed_at = null
  where r.message_id = p_message and r.email_status = 'sending' and r.email_attempts >= 3
    and r.email_claimed_at < now() - interval '15 minutes';

  return query
  with lot as (
    select r.id
    from public.message_recipients r
    where r.message_id = p_message
      and (r.email_status = 'pending'
           or (r.email_status = 'sending' and r.email_claimed_at < now() - interval '15 minutes'))
    order by r.created_at, r.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
    for update skip locked
  ), pris as (
    update public.message_recipients r
    set email_status = 'sending', email_claimed_at = now(), email_attempts = r.email_attempts + 1
    from lot
    where r.id = lot.id
    returning r.id, r.person_id, r.church_id, r.community_id, r.message_id
  )
  select pris.id, p.email, p.first_name, c.name, pris.community_id, co.default_locale, msg.title, msg.body,
         public.email_unsubscribe_token(m.id)
  from pris
  join public.persons p on p.id = pris.person_id
  join public.memberships m on m.person_id = pris.person_id and m.church_id = pris.church_id and m.archived_at is null
  join public.messages msg on msg.id = pris.message_id
  join kairo.churches c on c.id = pris.church_id
  join kairo.communities co on co.id = pris.community_id;
end;
$$;

create function public.finish_message_emails(p_sent uuid[], p_failed uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  update public.message_recipients r
  set email_status = 'sent', email_sent_at = now(), email_claimed_at = null
  where r.id = any (coalesce(p_sent, '{}')) and r.email_status = 'sending';
  -- Un échec repart dans la file, sauf au troisième essai
  update public.message_recipients r
  set email_status = case when r.email_attempts >= 3 then 'failed' else 'pending' end, email_claimed_at = null
  where r.id = any (coalesce(p_failed, '{}')) and r.email_status = 'sending';
$$;

-- ---------------------------------------------------------------------------
-- 7. Les messages de l'auteur et l'état de leurs envois (l'écran)
-- ---------------------------------------------------------------------------
create function public.my_sent_messages(p_church uuid)
returns table (
  id uuid,
  title text,
  body text,
  audience jsonb,
  show_on_home boolean,
  sent_at timestamptz,
  recipients integer,
  emails_pending integer,
  emails_sent integer,
  emails_failed integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select msg.id, msg.title, msg.body, msg.audience, msg.show_on_home, msg.sent_at,
         count(r.id)::integer,
         (count(r.id) filter (where r.email_status in ('pending', 'sending')))::integer,
         (count(r.id) filter (where r.email_status = 'sent'))::integer,
         (count(r.id) filter (where r.email_status = 'failed'))::integer
  from public.messages msg
  left join public.message_recipients r on r.message_id = msg.id
  where msg.church_id = p_church and msg.status = 'sent' and msg.archived_at is null
    and msg.author_person_id = public.current_person_id(msg.community_id)
    and public.my_session_is_active()
  group by msg.id
  order by msg.sent_at desc, msg.id
  limit 20;
$$;

revoke all on function private.validate_message_audience(uuid, jsonb), private.message_audience(uuid, jsonb),
  private.can_send_message(uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.message_audience_count(uuid, jsonb),
  public.send_message(uuid, uuid, text, text, jsonb, boolean), public.claim_message_emails(uuid, integer),
  public.finish_message_emails(uuid[], uuid[]), public.my_sent_messages(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.message_audience_count(uuid, jsonb),
  public.send_message(uuid, uuid, text, text, jsonb, boolean), public.my_sent_messages(uuid) to authenticated;
grant execute on function public.claim_message_emails(uuid, integer), public.finish_message_emails(uuid[], uuid[])
  to service_role;
