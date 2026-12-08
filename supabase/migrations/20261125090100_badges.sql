-- Lot 25 · Les tables des badges (V06-27, décision 17), sans écran : les écrans arrivent en 1.5.0.
-- ---------------------------------------------------------------------------
-- V06-27 · Les tables des badges (décision 17), sans écran (écrans en 1.5.0). Conditions en liste FERMÉE : aucune ne
-- dépend d'un don, et la base refuse toute autre condition. Un badge est automatique (une condition et, si elle se
-- compte, un seuil) ou remis en personne (manual, sans condition).
-- ---------------------------------------------------------------------------
create table public.badge_rules (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 40),
  icon text not null check (icon in ('check', 'users', 'lamp', 'calendar', 'book', 'heart', 'award')),
  message text check (message is null or length(message) <= 140),
  condition_type text check (condition_type in ('streak', 'total_attendances', 'verse_days', 'seniority_months',
    'tribe', 'department', 'profile_complete')),
  threshold integer check (threshold between 1 and 520),
  manual boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (manual = (condition_type is null)),
  check ((condition_type in ('streak', 'total_attendances', 'verse_days', 'seniority_months')) = (threshold is not null)),
  unique (community_id, church_id, id),
  foreign key (community_id, church_id) references kairo.churches (community_id, id)
);
create index badge_rules_church on public.badge_rules (community_id, church_id);

create table public.badge_awards (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities (id),
  church_id uuid not null,
  badge_rule_id uuid not null,
  person_id uuid not null,
  awarded_at timestamptz not null default now(),
  awarded_by uuid,
  archived_at timestamptz,
  unique (badge_rule_id, person_id),
  foreign key (community_id, church_id, badge_rule_id) references public.badge_rules (community_id, church_id, id),
  foreign key (community_id, person_id) references public.persons (community_id, id),
  foreign key (community_id, awarded_by) references public.persons (community_id, id)
);
create index badge_awards_person on public.badge_awards (person_id);
create index badge_awards_rule on public.badge_awards (badge_rule_id);
create index badge_awards_church on public.badge_awards (community_id, church_id);
create index badge_awards_by on public.badge_awards (awarded_by);

alter table public.badge_rules enable row level security;
alter table public.badge_awards enable row level security;
revoke all on public.badge_rules from public, anon, authenticated, service_role;
revoke all on public.badge_awards from public, anon, authenticated, service_role;
grant select on public.badge_rules to authenticated;
grant select on public.badge_awards to authenticated;
-- Les badges de l'église : lus par ses membres. Les badges obtenus : par la personne seule (aucun classement).
create policy badge_rules_select_members on public.badge_rules for select to authenticated
  using (archived_at is null and public.is_church_member(church_id) and public.my_session_is_active());
create policy badge_awards_select_own on public.badge_awards for select to authenticated
  using (archived_at is null and person_id = public.current_person_id(community_id)
         and public.my_session_is_active());
create trigger audit after insert or update or delete on public.badge_rules
  for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.badge_awards
  for each row execute function public.audit_trigger('masque');

-- Une fiche supprimée (Loi 25, décision 16) : ses badges s'effacent avec elle
create function private.forget_badges_on_erasure()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.badge_awards where person_id = new.id;
  update public.badge_awards set awarded_by = null where awarded_by = new.id;
  return new;
end;
$$;
create trigger forget_badges_on_erasure after update of anonymized_at on public.persons
  for each row when (old.anonymized_at is null and new.anonymized_at is not null)
  execute function private.forget_badges_on_erasure();
revoke all on function private.forget_badges_on_erasure() from public, anon, authenticated, service_role;
