-- Lot H2 · Les modifications qui manquaient à l'administration (hors plan, audit du 30 novembre 2026). Rien n'est effacé
-- (règle 5) : on archive, on restaure, on ajoute. Chaque table touchée a déjà son déclencheur d'audit ; les visites
-- pastorales gardent leur audit masqué (règle 6).
--
-- 1. Annonces : l'auteur corrige le titre et le texte d'une annonce envoyée, ou la retire. Une annonce retirée
--    disparaît de l'application des fidèles (les lectures filtrent déjà archived_at) ; un courriel déjà parti ne se
--    rappelle pas (l'écran le dit). L'auteur doit encore avoir le droit d'écrire à ce public.
-- 2. Groupes : restaurer une tribu ou un département archivé (super admin, pasteur principal, comme l'archivage ; ses
--    anciens membres ne reviennent pas) ; retirer un membre d'un département (son responsable, le pasteur, le super
--    admin, comme les demandes d'adhésion). La tribu se retire déjà par « Sans tribu » (assign_tribe).
-- 3. Cultes : restaurer un culte archivé (avec les dates archivées en même temps que lui, quand toute la série l'a
--    été) ou un type de culte (can_manage_services, comme l'archivage).
-- 4. Visites pastorales : ajouter une précision à une visite, sans réécrire le compte rendu (un journal). Table à
--    part, sans aucun droit direct : on la lit par read_pastoral_visits, qui journalise la lecture.
-- 5. Dons : « Corriger » un don (correct_donation, qui passe par update_donation du lot 29) ; le registre rend les
--    identifiants de catégorie et de mode pour préremplir la correction.

-- ---------------------------------------------------------------------------
-- 1. Annonces
-- ---------------------------------------------------------------------------
alter table public.messages add column edited_at timestamptz;

create function public.edit_sent_message(p_message uuid, p_title text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_m public.messages;
begin
  select * into v_m from public.messages where id = p_message and status = 'sent' and archived_at is null for update;
  if v_m.id is null or v_m.author_person_id is distinct from public.current_person_id(v_m.community_id)
    or not private.can_send_message(v_m.church_id, v_m.audience) then
    raise exception 'Seul l''auteur corrige son annonce' using errcode = '42501';
  end if;
  -- Les contraintes de la table vérifient les longueurs (titre 1 à 120, texte 1 à 5 000)
  update public.messages set title = btrim(p_title), body = btrim(p_body), edited_at = now() where id = v_m.id;
end;
$$;

create function public.withdraw_message(p_message uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_m public.messages;
begin
  select * into v_m from public.messages where id = p_message and status = 'sent' and archived_at is null for update;
  if v_m.id is null or v_m.author_person_id is distinct from public.current_person_id(v_m.community_id)
    or not private.can_send_message(v_m.church_id, v_m.audience) then
    raise exception 'Seul l''auteur retire son annonce' using errcode = '42501';
  end if;
  update public.messages set archived_at = now() where id = v_m.id;
end;
$$;

-- La liste de l'auteur montre maintenant si une annonce a été corrigée
drop function public.my_sent_messages(uuid);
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
  emails_failed integer,
  edited_at timestamptz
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
         (count(r.id) filter (where r.email_status = 'failed'))::integer,
         msg.edited_at
  from public.messages msg
  left join public.message_recipients r on r.message_id = msg.id
  where msg.church_id = p_church and msg.status = 'sent' and msg.archived_at is null
    and msg.author_person_id = public.current_person_id(msg.community_id)
    and public.my_session_is_active()
  group by msg.id
  order by msg.sent_at desc, msg.id
  limit 20;
$$;

-- ---------------------------------------------------------------------------
-- 2. Groupes
-- ---------------------------------------------------------------------------
create function public.restore_group(p_type text, p_group uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_church uuid;
begin
  if p_type = 'tribe' then
    select t.church_id into v_church from public.tribes t where t.id = p_group and t.archived_at is not null for update;
  elsif p_type = 'department' then
    select d.church_id into v_church from public.departments d where d.id = p_group and d.archived_at is not null for update;
  end if;
  if v_church is null then
    raise exception 'Groupe inconnu ou déjà actif' using errcode = '42501';
  end if;
  if not public.my_session_is_active() then
    raise exception 'Session inactive' using errcode = '42501';
  end if;
  perform public.authorize_group_change(v_church);
  -- Un groupe actif du même nom : l'index unique refuse (23505)
  if p_type = 'tribe' then
    update public.tribes set archived_at = null where id = p_group;
  else
    update public.departments set archived_at = null where id = p_group;
  end if;
end;
$$;

create function public.remove_department_member(p_membership uuid, p_department uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ligne public.group_members;
begin
  select g.* into v_ligne from public.group_members g
    where g.membership_id = p_membership and g.group_type = 'department' and g.group_id = p_department
      and g.status = 'active'
    for update;
  if v_ligne.id is null or not public.my_session_is_active() or not (
    public.has_role(v_ligne.church_id, array['dept_leader']::public.app_role[], v_ligne.group_id)
    or public.has_role(v_ligne.church_id, array['super_admin', 'pastor']::public.app_role[])
  ) then
    raise exception 'Retrait refusé' using errcode = '42501';
  end if;
  update public.group_members
  set status = 'left', decided_at = now(), decided_by_person_id = public.current_person_id(v_ligne.community_id)
  where id = v_ligne.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Cultes
-- ---------------------------------------------------------------------------
create function public.restore_service(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.services;
begin
  select * into s from public.services where id = p_id and archived_at is not null for update;
  if s.id is null or not public.my_session_is_active() or not public.can_manage_services(s.church_id) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  -- La série archivée avec ce culte (même instant, archive_service) revient avec lui
  update public.service_schedules set archived_at = null
    where id = s.schedule_id and archived_at is not null and archived_at = s.archived_at;
  update public.services set archived_at = null
    where schedule_id = s.schedule_id and archived_at = s.archived_at;
end;
$$;

create function public.restore_service_type(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_church uuid;
begin
  select church_id into v_church from public.service_types where id = p_id and archived_at is not null for update;
  if v_church is null or not public.my_session_is_active() or not public.can_manage_services(v_church) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  update public.service_types set archived_at = null where id = p_id;
end;
$$;

-- Les cultes et types archivés de l'église, pour l'écran « Restaurer » (lecture de qui gère les cultes)
create function public.archived_services(p_church uuid)
returns table (kind text, id uuid, title text, starts_at timestamptz, archived_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.my_session_is_active() or not public.can_manage_services(p_church) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  return query
    (select 'type'::text, t.id, t.name, null::timestamptz, t.archived_at
     from public.service_types t where t.church_id = p_church and t.archived_at is not null
     order by t.archived_at desc limit 50)
    union all
    (select 'service'::text, s.id, s.title, s.starts_at, s.archived_at
     from public.services s where s.church_id = p_church and s.archived_at is not null and s.starts_at >= now()
     order by s.archived_at desc, s.starts_at limit 50);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Visites pastorales : les précisions
-- ---------------------------------------------------------------------------
create table public.pastoral_visit_addenda (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  visit_id uuid not null references public.pastoral_visits (id) on delete restrict,
  author_person_id uuid not null,
  body text not null check (body ~ '[^[:space:]]' and char_length(btrim(body)) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, author_person_id) references public.persons (community_id, id) on delete restrict
);
create index pastoral_visit_addenda_visit_idx on public.pastoral_visit_addenda (visit_id, created_at);
create index pastoral_visit_addenda_community_idx on public.pastoral_visit_addenda (community_id);
create index pastoral_visit_addenda_church_idx on public.pastoral_visit_addenda (church_id);
create index pastoral_visit_addenda_author_idx on public.pastoral_visit_addenda (author_person_id);
-- Règle 1 : RLS activée ; AUCUNE politique ni aucun droit direct (comme pastoral_visits) : lecture et écriture par les
-- fonctions ci-dessous seulement
alter table public.pastoral_visit_addenda enable row level security;
revoke all on public.pastoral_visit_addenda from public, anon, authenticated, service_role;
create trigger audit after insert or update or delete on public.pastoral_visit_addenda
  for each row execute function public.audit_trigger('masque');

create function public.add_pastoral_visit_addendum(p_visit uuid, p_body text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v public.pastoral_visits; result uuid;
begin
  select * into v from public.pastoral_visits where id = p_visit;
  if v.id is null or not public.can_access_pastoral_visits(v.membership_id)
    or not exists (select 1 from public.memberships m where m.id = v.membership_id and m.archived_at is null) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_body is null or p_body !~ '[^[:space:]]' or char_length(btrim(p_body)) > 2000 then
    raise exception 'Précision invalide' using errcode = '23514';
  end if;
  insert into public.pastoral_visit_addenda (community_id, church_id, visit_id, author_person_id, body)
    values (v.community_id, v.church_id, v.id, public.current_person_id(v.community_id), btrim(p_body))
    returning id into result;
  return result;
end;
$$;

-- La lecture rend aussi les précisions de chaque visite (dans l'ordre), toujours journalisée
drop function public.read_pastoral_visits(uuid);
create function public.read_pastoral_visits(p_membership uuid)
returns table(id uuid, kind text, happened_on date, summary text, follow_up text, author_person_id uuid, addenda jsonb)
language plpgsql security definer set search_path = '' as $$
begin
 if not public.can_access_pastoral_visits(p_membership) then
  raise exception 'Accès refusé' using errcode = '42501'; end if;
 return query with readable as materialized (
  select v.* from public.pastoral_visits v where v.membership_id = p_membership
 ), logged as (
  insert into public.audit_log(community_id, church_id, actor_user_id, actor_person_id, actor_db_role, table_name, row_id,
    action, masked)
  select v.community_id, v.church_id, auth.uid(), public.current_person_id(v.community_id),
   coalesce(nullif(current_setting('role', true), 'none'), session_user), 'pastoral_visits', v.id, 'read_sensitive', true
  from readable v returning row_id
 ) select v.id, v.kind, v.happened_on, v.summary, v.follow_up, v.author_person_id,
     coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'body', a.body, 'created_at', a.created_at,
       'author_person_id', a.author_person_id) order by a.created_at, a.id)
       from public.pastoral_visit_addenda a where a.visit_id = v.id), '[]'::jsonb)
   from readable v join logged l on l.row_id = v.id
   order by v.happened_on desc, v.created_at desc, v.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Dons : corriger un don (le trésorier, par update_donation qui revérifie tout) sans changer son culte ni son
--    donateur ; le registre rend la catégorie et le mode de chaque ligne, pour préremplir la correction
-- ---------------------------------------------------------------------------
create function public.correct_donation(p_id uuid, p_category uuid, p_method uuid, p_amount_cents integer,
  p_donated_on date)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.donations;
begin
  select * into d from public.donations where id = p_id and archived_at is null;
  if d.id is null or not public.my_session_is_active() then
    raise exception 'Seul le trésorier corrige les dons' using errcode = '42501';
  end if;
  perform public.update_donation(p_id, p_category, p_method, p_amount_cents, p_donated_on, d.service_id, d.person_id);
end;
$$;

drop function public.donation_register(uuid, date, date);
create function public.donation_register(p_church uuid, p_from date, p_to date)
returns table (id uuid, donated_on date, service_title text, category_name text, method_name text, amount_cents integer,
  currency text, is_named boolean, donor_name text, recorded_at timestamptz, category_id uuid, method_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.donated_on, s.title, c.name, pm.name, d.amount_cents, d.currency, d.person_id is not null,
         case when d.person_id is not null then p.first_name || ' ' || p.last_name end, d.created_at,
         d.category_id, d.payment_method_id
  from public.donations d
  join public.donation_categories c on c.id = d.category_id
  join public.payment_methods pm on pm.id = d.payment_method_id
  left join public.services s on s.id = d.service_id
  left join public.persons p on p.id = d.person_id
  where d.church_id = p_church and d.archived_at is null and d.donated_on between p_from and p_to
    and p_to - p_from between 0 and 366
    and (case when d.person_id is null then public.can_read_donations(p_church)
              else public.has_sensitive_access(p_church, 'named_donations') end)
  order by d.donated_on desc, d.created_at desc;
$$;

-- ---------------------------------------------------------------------------
-- 6. Droits
-- ---------------------------------------------------------------------------
revoke all on function
  public.edit_sent_message(uuid, text, text),
  public.withdraw_message(uuid),
  public.my_sent_messages(uuid),
  public.restore_group(text, uuid),
  public.remove_department_member(uuid, uuid),
  public.restore_service(uuid),
  public.restore_service_type(uuid),
  public.archived_services(uuid),
  public.add_pastoral_visit_addendum(uuid, text),
  public.read_pastoral_visits(uuid),
  public.correct_donation(uuid, uuid, uuid, integer, date),
  public.donation_register(uuid, date, date)
from public, anon, authenticated, service_role;
grant execute on function
  public.edit_sent_message(uuid, text, text),
  public.withdraw_message(uuid),
  public.my_sent_messages(uuid),
  public.restore_group(text, uuid),
  public.remove_department_member(uuid, uuid),
  public.restore_service(uuid),
  public.restore_service_type(uuid),
  public.archived_services(uuid),
  public.add_pastoral_visit_addendum(uuid, text),
  public.read_pastoral_visits(uuid),
  public.correct_donation(uuid, uuid, uuid, integer, date),
  public.donation_register(uuid, date, date)
to authenticated;
