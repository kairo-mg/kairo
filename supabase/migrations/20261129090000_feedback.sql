-- Lot 33 · V08-02 · « Donner mon avis » (cahier 7) : pendant la bêta, chaque personne de l'église (fidèle ou responsable)
-- envoie un retour court depuis l'écran où elle se trouve ; le super admin de l'église les lit et les trie (bloquant,
-- important, plus tard : fiche 0.8.0, V08-03). Rien n'est effacé : un retour traité est marqué « fait », pas supprimé.
-- Écriture uniquement par les deux fonctions ci-dessous ; lecture : l'auteur lit les siens, le super admin (aal2)
-- ceux de son église. Le message passe au journal d'audit masqué (il peut contenir un nom).

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  church_id uuid not null,
  person_id uuid not null,
  page text not null check (char_length(page) between 1 and 200),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  severity text check (severity in ('blocking', 'important', 'later')),
  status text not null default 'new' check (status in ('new', 'triaged', 'done')),
  triaged_by uuid,
  triaged_at timestamptz,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  foreign key (community_id, church_id) references kairo.churches (community_id, id),
  foreign key (community_id, person_id) references public.persons (community_id, id),
  foreign key (community_id, triaged_by) references public.persons (community_id, id),
  -- Un retour trié a un niveau ; un retour nouveau n'en a pas encore
  check ((status = 'new') = (severity is null))
);
create index feedback_church on public.feedback (community_id, church_id, created_at desc);
create index feedback_person on public.feedback (person_id);
create index feedback_triaged_by on public.feedback (triaged_by);

alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated, service_role;
grant select on public.feedback to authenticated;
create policy feedback_select_scope on public.feedback for select to authenticated using (
  public.my_session_is_active() and archived_at is null and (
    person_id = public.current_person_id(community_id)
    or public.has_role(church_id, array['super_admin']::public.app_role[])
  )
);
create trigger audit after insert or update or delete on public.feedback
  for each row execute function public.audit_trigger('masque');

-- Envoyer un retour : une personne qui a une appartenance active dans l'église (les responsables en ont une aussi).
-- Au plus 20 retours par personne sur 24 heures (un formulaire public au sein de l'église ne doit pas devenir un
-- moyen d'inonder le super admin).
create function public.submit_feedback(p_church uuid, p_page text, p_message text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  m public.memberships;
  v_message text := btrim(coalesce(p_message, ''));
  v_page text := btrim(coalesce(p_page, ''));
  result uuid;
begin
  select member.* into m from public.memberships member join kairo.churches c on c.id = member.church_id
  where member.church_id = p_church and member.archived_at is null and c.archived_at is null
    and member.person_id = public.current_person_id(member.community_id)
  limit 1;
  if not found or not public.my_session_is_active() then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if char_length(v_message) not between 1 and 2000 or char_length(v_page) not between 1 and 200
    or v_page !~ '^/' then
    raise exception 'Retour invalide' using errcode = '23514';
  end if;
  if (select count(*) from public.feedback f where f.person_id = m.person_id
      and f.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'Trop de retours' using errcode = '54000';
  end if;
  insert into public.feedback (community_id, church_id, person_id, page, message)
    values (m.community_id, m.church_id, m.person_id, v_page, v_message) returning id into result;
  return result;
end;
$$;

-- Trier un retour : le super admin de l'église (aal2 par has_role). Un niveau donné passe le retour à « trié » ;
-- « fait » le marque traité.
create function public.triage_feedback(p_feedback uuid, p_severity text, p_done boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  f public.feedback;
begin
  select * into f from public.feedback where id = p_feedback and archived_at is null for update;
  if not found or not public.my_session_is_active()
    or not public.has_role(f.church_id, array['super_admin']::public.app_role[]) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_severity is null or p_severity not in ('blocking', 'important', 'later') then
    raise exception 'Niveau invalide' using errcode = '23514';
  end if;
  update public.feedback set severity = p_severity,
    status = case when coalesce(p_done, false) then 'done' else 'triaged' end,
    triaged_by = public.current_person_id(f.community_id), triaged_at = now()
  where id = f.id;
  return true;
end;
$$;

revoke all on function public.submit_feedback(uuid, text, text), public.triage_feedback(uuid, text, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_feedback(uuid, text, text), public.triage_feedback(uuid, text, boolean)
  to authenticated;
