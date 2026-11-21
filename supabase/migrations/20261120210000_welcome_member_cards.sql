-- V03-07 · Fiche sans compte et carte personnelle. Aucune écriture directe.
create table public.member_cards (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references kairo.communities(id),
  church_id uuid not null,
  membership_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (community_id, church_id, membership_id)
    references public.memberships(community_id, church_id, id)
);
create index member_cards_community_idx on public.member_cards(community_id);
create index member_cards_church_idx on public.member_cards(church_id);
create unique index member_cards_active_idx on public.member_cards(membership_id) where revoked_at is null;
alter table public.member_cards enable row level security;
-- L'empreinte ne se lit pas par l'API, même par l'accueil : les fonctions seules émettent/révoquent.
revoke all on public.member_cards from anon, authenticated;
create trigger audit after insert or update or delete on public.member_cards
  for each row execute function public.audit_trigger('masque');

create function public.create_welcome_membership(
  p_church uuid, p_first_name text, p_last_name text, p_sex text, p_consent_version text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_community uuid; v_person uuid; v_membership uuid;
begin
  if not public.has_role(p_church, array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Création refusée' using errcode = '42501';
  end if;
  if p_consent_version is distinct from 'v1' then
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

-- Le jeton de 256 bits ne sort qu'à l'émission. Réémettre révoque l'ancienne carte, sans effacer sa trace.
create function public.issue_member_card(p_membership uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_m public.memberships; v_token text;
begin
  select * into v_m from public.memberships where id = p_membership and archived_at is null;
  if v_m.id is null or not public.has_role(v_m.church_id, array['welcome','pastor','super_admin']::public.app_role[]) then
    raise exception 'Carte refusée' using errcode = '42501';
  end if;
  perform 1 from public.memberships where id = p_membership for update;
  v_token := rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=');
  update public.member_cards set revoked_at = now() where membership_id = p_membership and revoked_at is null;
  insert into public.member_cards(community_id, church_id, membership_id, token_hash)
    values(v_m.community_id, v_m.church_id, v_m.id, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  return v_token;
end;
$$;
revoke all on function public.create_welcome_membership(uuid,text,text,text,text) from public, anon, authenticated, service_role;
revoke all on function public.issue_member_card(uuid) from public, anon, authenticated, service_role;
grant execute on function public.create_welcome_membership(uuid,text,text,text,text) to authenticated;
grant execute on function public.issue_member_card(uuid) to authenticated;
