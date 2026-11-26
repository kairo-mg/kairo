-- Lot P6b · P6-04 · admin_member_file : la fiche d'un fidèle dans l'administration en un appel. Mêmes contenus que les
-- lectures d'avant (fonctions et tables lues par la RLS), refusé hors du périmètre, isolation entre églises et entre
-- communautés, anon refusé, service_role sans droit. Comptes (seed.sql) : pasteur@ (pasteur principal de
-- Saint-Hyacinthe 0c…01), tribu@ (responsable de « Tribu 1 » : fidele@ y est, media@ est dans « Tribu 2 »), accueil@,
-- fidele@ (aucun rôle ; son foyer : lui et « Enfant Test »), tableau-pasteur@ (pasteur de Montréal 0c…03),
-- superadmin-test@ (autre communauté). Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(22);

create temporary table mf_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on mf_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from mf_sessions;
create function tests.mf_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.mf_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table mf_c as select
  '0c000000-0000-4000-8000-000000000001'::uuid as sh,
  '0c000000-0000-4000-8000-000000000003'::uuid as montreal,
  'ae000000-0000-4000-8000-000000000009'::uuid as fidele,
  'ae000000-0000-4000-8000-000000000008'::uuid as media,
  'ae000011-0000-4000-8000-000000000001'::uuid as lumiere;
grant select on mf_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Le pasteur principal : la fiche complète, identique aux lectures qu'elle remplace
-- ---------------------------------------------------------------------------
select tests.mf_login('pasteur@test.local');
create temporary table mf_r as select public.admin_member_file((select sh from mf_c), (select fidele from mf_c)) as r;
select is((select r -> 'membership' ->> 'id' from mf_r), 'ae000000-0000-4000-8000-000000000009', 'pasteur : la fiche');
select is((select r -> 'person' ->> 'email' from mf_r), (select email from public.persons where id = 'ad000000-0000-4000-8000-000000000009'),
  '... ses coordonnées, comme la lecture directe');
select is((select r -> 'groups' from mf_r),
  (select jsonb_agg(jsonb_build_object('group_type', g.group_type, 'group_id', g.group_id) order by g.group_type, g.group_id)
   from public.group_members g where g.membership_id = (select fidele from mf_c) and g.status = 'active'),
  '... ses groupes actifs');
select is((select jsonb_array_length(r -> 'household') from mf_r), 2, '... son foyer : lui et son enfant');
select is((select r -> 'household' -> 0 ->> 'relation' from mf_r), 'responsible', '... le responsable en premier');
select ok((select r -> 'people' @> '[{"first_name": "Enfant"}]'::jsonb from mf_r), '... le nom de l''enfant');
select ok((select (r -> 'people' -> 1 ->> 'birth_date') is not null or (r -> 'people' -> 0 ->> 'birth_date') is not null from mf_r),
  '... sa date de naissance (pour l''âge), comme avant');
select is((select r -> 'note_permissions' from mf_r),
  (select to_jsonb(n) from public.pastoral_note_permissions((select fidele from mf_c)) n), '... droits sur les notes, ceux de pastoral_note_permissions');
select is((select (r ->> 'visit_access')::boolean from mf_r), public.can_access_pastoral_visits((select fidele from mf_c)),
  '... droit sur les visites, celui de can_access_pastoral_visits');
select is((select jsonb_array_length(r -> 'history') from mf_r),
  (select least(count(*), 20)::int from public.membership_status_history where membership_id = (select fidele from mf_c)),
  '... son historique de statut');
select is((select r -> 'path' from mf_r), '[]'::jsonb, '... membre : pas de parcours');
select is((select (r ->> 'notes_retention_years')::int from mf_r),
  (select notes_retention_years from public.church_settings where church_id = (select sh from mf_c)), '... la durée de conservation des notes');

-- Le parcours d'une personne de l'assemblée (Montréal), lu par son pasteur
select tests.mf_login('tableau-pasteur@test.local');
select is((select public.admin_member_file((select montreal from mf_c), (select lumiere from mf_c)) -> 'path'),
  (select jsonb_agg(to_jsonb(s)) from public.membership_path((select lumiere from mf_c)) s), 'assemblée : le parcours de membership_path');
select is((select (public.admin_member_file((select montreal from mf_c), (select lumiere from mf_c)) ->> 'can_record_step')::boolean),
  public.can_record_membership_step((select lumiere from mf_c)), '... et le droit de noter une étape');

-- ---------------------------------------------------------------------------
-- 2. Refusé : hors du périmètre, autre église, autre communauté (null : rien n'est révélé)
-- ---------------------------------------------------------------------------
select tests.mf_login('tribu@test.local');
select isnt(public.admin_member_file((select sh from mf_c), (select fidele from mf_c)), null, 'responsable de Tribu 1 : la fiche d''un membre de sa tribu');
select is(public.admin_member_file((select sh from mf_c), (select media from mf_c)), null, '... pas celle d''une autre tribu');
select tests.mf_login('fidele@test.local');
select is(public.admin_member_file((select sh from mf_c), (select media from mf_c)), null, 'un fidèle : pas la fiche d''un autre');
select tests.mf_login('pasteur@test.local');
select is(public.admin_member_file((select montreal from mf_c), (select fidele from mf_c)), null,
  'une appartenance de Saint-Hyacinthe demandée pour Montréal : rien');
select is(public.admin_member_file((select montreal from mf_c), (select lumiere from mf_c)), null,
  'le pasteur de Saint-Hyacinthe : pas une fiche de Montréal');
select tests.mf_login('superadmin-test@test.local');
select is(public.admin_member_file((select sh from mf_c), (select fidele from mf_c)), null, 'une autre communauté : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. anon refusé, service_role sans droit, SECURITY INVOKER
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select public.admin_member_file('0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009') $$,
  '42501', null, 'anon : refusé');
reset role;
select is((select prosecdef from pg_proc where oid = 'public.admin_member_file(uuid, uuid)'::regprocedure)
  or has_function_privilege('service_role', 'public.admin_member_file(uuid, uuid)', 'execute'), false,
  'SECURITY INVOKER, et service_role sans droit');

select * from finish();
rollback;
