-- V06-05 · Les messages de l'église et leurs destinataires (décision 13 : « messages à sens unique, audience calculée
-- puis figée »). Ce lot pose le MODÈLE : l'écran d'écriture (V06-06) et l'envoi qui fige la liste et alimente la file
-- (V06-07) arrivent au lot 21, avec leurs fonctions.
--
--   messages : l'auteur, le titre, le texte, l'AUDIENCE déclarative (JSON validé par Zod dans packages/core, et dans sa
--              forme par la base : un objet avec « cible »), les canaux (application, courriel, notification poussée),
--              l'affichage sur l'accueil, le statut (brouillon, envoyé) et la date d'envoi.
--   message_recipients : la liste FIGÉE à l'envoi (une ligne par personne et par message), avec l'état de chaque canal
--              et la lecture.
-- Lecture : l'auteur lit ses messages et l'état de leurs envois ; un destinataire lit les messages qu'il a reçus et SA
-- ligne de destinataire. Aucune écriture directe : les fonctions du lot 21. Règle 12 : jamais modifiée une fois fusionnée.

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  author_person_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  body text not null check (length(btrim(body)) between 1 and 5000),
  audience jsonb not null check (jsonb_typeof(audience) = 'object' and audience ? 'cible'),
  channels text[] not null default array['app']
    check (cardinality(channels) between 1 and 3 and channels <@ array['app', 'email', 'push']),
  show_on_home boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'sent')),
  sent_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id) references kairo.churches (community_id, id) on delete restrict,
  foreign key (community_id, author_person_id) references public.persons (community_id, id) on delete restrict,
  unique (community_id, church_id, id),
  check ((status = 'sent') = (sent_at is not null))
);
create index messages_church_idx on public.messages (church_id, sent_at desc);
create index messages_community_idx on public.messages (community_id);
create index messages_author_idx on public.messages (author_person_id);

create table public.message_recipients (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  message_id uuid not null,
  person_id uuid not null,
  push_status text not null default 'skipped' check (push_status in ('pending', 'sent', 'failed', 'skipped')),
  email_status text not null default 'skipped' check (email_status in ('pending', 'sent', 'failed', 'skipped')),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id, message_id)
    references public.messages (community_id, church_id, id) on delete restrict,
  foreign key (community_id, person_id) references public.persons (community_id, id) on delete restrict,
  unique (message_id, person_id)
);
create index message_recipients_person_idx on public.message_recipients (person_id, created_at desc);
create index message_recipients_church_idx on public.message_recipients (church_id);
create index message_recipients_community_idx on public.message_recipients (community_id);

alter table public.messages enable row level security;
alter table public.message_recipients enable row level security;

-- La personne connectée a-t-elle reçu ce message ? (SECURITY DEFINER : évite une récursion entre les deux politiques)
create function public.is_message_recipient(p_message uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.message_recipients r
    where r.message_id = p_message and r.person_id = public.current_person_id(r.community_id)
  );
$$;
create function public.is_message_author(p_message uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.messages m
    where m.id = p_message and m.author_person_id = public.current_person_id(m.community_id)
  );
$$;
revoke all on function public.is_message_recipient(uuid), public.is_message_author(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.is_message_recipient(uuid), public.is_message_author(uuid) to authenticated;

create policy messages_select_author on public.messages
  for select to authenticated
  using (author_person_id = (select public.current_person_id(community_id)));
-- Un destinataire ne voit que les messages ENVOYÉS qu'il a reçus (jamais un brouillon)
create policy messages_select_recipient on public.messages
  for select to authenticated
  using (status = 'sent' and archived_at is null and public.is_message_recipient(id));

create policy message_recipients_select_self on public.message_recipients
  for select to authenticated
  using (person_id = (select public.current_person_id(community_id)));
-- L'auteur voit l'état des envois de SES messages (pas leur lecture par une autre voie)
create policy message_recipients_select_author on public.message_recipients
  for select to authenticated
  using (public.is_message_author(message_id));

-- Règle 1 : GRANT explicite, lecture seulement
revoke all on public.messages, public.message_recipients from public, anon, authenticated, service_role;
grant select on public.messages, public.message_recipients to authenticated;

create trigger audit after insert or update or delete on public.messages
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.message_recipients
  for each row execute function public.audit_trigger();
