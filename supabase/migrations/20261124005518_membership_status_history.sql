-- V05-06 · Historique des statuts (décision 12, cahier 4.18). Chaque changement du statut d'une appartenance écrit une
-- ligne : ancien statut, nouveau, par qui, quand, motif. Un DÉCLENCHEUR l'écrit : impossible de l'oublier, même depuis
-- une fonction future (officialisation V05-09, archivage V05-10, passage automatique V05-07).
--
-- Le motif : la fonction qui change le statut le déclare pour sa transaction avec
--   select set_config('kairo.status_reason', 'newcomer_90_days', true);
-- Sans déclaration, le motif est « manual ». Les motifs connus sont listés dans la contrainte.
-- Lecture : la personne elle-même, le parent pour son enfant (V03-05) ; ceux qui lisent déjà l'appartenance (in_scope : pasteur, super admin, responsable
-- de SA tribu ou de SON département, aal2). Aucune écriture directe : seul le déclencheur écrit.
-- Règle 12 : jamais modifiée une fois fusionnée.

create table public.membership_status_history (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id) on delete restrict,
  church_id uuid not null,
  membership_id uuid not null,
  -- Nul pour la création de l'appartenance (ou la reprise de l'existant ci-dessous)
  old_status public.membership_status,
  new_status public.membership_status not null,
  -- Nul pour un changement fait par un job (pg_cron) ou par le serveur
  changed_by_person_id uuid,
  reason text not null default 'manual' check (reason in (
    'initial', 'registration', 'manual', 'newcomer_90_days', 'officialisation', 'archive', 'restore', 'adult_18'
  )),
  changed_at timestamptz not null default now(),
  foreign key (community_id, church_id, membership_id)
    references public.memberships (community_id, church_id, id) on delete restrict,
  foreign key (community_id, changed_by_person_id) references public.persons (community_id, id) on delete restrict,
  check (old_status is distinct from new_status)
);
create index membership_status_history_membership_idx
  on public.membership_status_history (membership_id, changed_at desc);
create index membership_status_history_church_idx on public.membership_status_history (church_id);
create index membership_status_history_community_idx on public.membership_status_history (community_id);
create index membership_status_history_changed_by_idx on public.membership_status_history (changed_by_person_id);

alter table public.membership_status_history enable row level security;

create policy membership_status_history_select on public.membership_status_history
  for select to authenticated
  using (
    exists (
      select 1 from public.memberships m
      where m.id = membership_id
        and (m.person_id = (select public.current_person_id(m.community_id))
             or public.is_household_responsible_for(m.person_id))
    )
    or public.in_scope(membership_id)
  );

-- Règle 1 : GRANT explicite, lecture seulement
revoke all on public.membership_status_history from public, anon, authenticated, service_role;
grant select on public.membership_status_history to authenticated;
grant select on public.membership_status_history to service_role;

create trigger audit after insert or update or delete on public.membership_status_history
  for each row execute function public.audit_trigger();

-- Le déclencheur : à la création d'une appartenance, puis à chaque changement de statut
create function public.record_membership_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text := coalesce(nullif(current_setting('kairo.status_reason', true), ''),
                            case when tg_op = 'INSERT' then 'registration' else 'manual' end);
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  insert into public.membership_status_history (
    community_id, church_id, membership_id, old_status, new_status, changed_by_person_id, reason
  ) values (
    new.community_id, new.church_id, new.id,
    case when tg_op = 'UPDATE' then old.status end, new.status,
    public.current_person_id(new.community_id), v_reason
  );
  return new;
end;
$$;
revoke all on function public.record_membership_status() from public, anon, authenticated, service_role;

create trigger membership_status_history
  after insert or update of status on public.memberships
  for each row execute function public.record_membership_status();

-- Reprise de l'existant : une ligne « initial » par appartenance, datée de son arrivée
insert into public.membership_status_history (
  community_id, church_id, membership_id, old_status, new_status, reason, changed_at
)
select m.community_id, m.church_id, m.id, null, m.status, 'initial', m.joined_at
from public.memberships m;
