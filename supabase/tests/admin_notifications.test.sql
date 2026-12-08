-- Lot G1 · La cloche de l'administration. Chaque source garde ses règles : le responsable du département et le pasteur
-- voient la demande d'adhésion, pas l'accueil ; l'accueil et le pasteur voient l'inscription à valider, pas le
-- trésorier ; seul le pasteur principal voit la proposition de rôle ; l'alerte d'absence va à son destinataire. « Lu »
-- par élément et « tout lu ». Refusé : un élément hors de sa liste, sans session, anon, lecture directe. Tout est annulé.
-- Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(24);

create temporary table an_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on an_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from an_sessions;
create function tests.an_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.an_sessions where email = p_email)))::text, true);
end;
$$;
create function tests.an_kinds() returns text language sql as $$
  select coalesce(string_agg(distinct k, ',' order by k), '')
  from jsonb_array_elements(public.admin_notifications('0c000000-0000-4000-8000-000000000001') -> 'items') e,
       lateral (select e ->> 'kind' as k) x;
$$;
grant execute on function tests.an_kinds() to authenticated;
create temporary table an_ids (nom text primary key, id uuid);
grant select, insert on an_ids to authenticated;

-- Les quatre sources, à Saint-Hyacinthe
insert into an_ids values ('demande', gen_random_uuid()), ('proposition', gen_random_uuid()), ('invitation', gen_random_uuid());
-- L'alerte d'absence de démonstration (seed.sql) a déjà sa notification : on la donne au responsable de tribu, récente
update public.notifications set person_id = 'ad000001-0000-4000-8000-000000000003', read_at = null, created_at = now()
  where absence_alert_id = 'e1400000-0000-4000-8000-000000000010';
insert into an_ids select 'absence', id from public.notifications
  where absence_alert_id = 'e1400000-0000-4000-8000-000000000010';
insert into public.group_members (id, community_id, church_id, membership_id, group_type, group_id, status)
  select id, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
    'ae000000-0000-4000-8000-000000000009', 'department', 'df000000-0000-4000-8000-000000000001', 'pending'
  from an_ids where nom = 'demande';
insert into public.role_proposals (id, community_id, church_id, membership_id, role, proposed_by_person_id)
  select id, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
    'ae000000-0000-4000-8000-000000000008', 'treasurer', 'ad000000-0000-4000-8000-000000000003'
  from an_ids where nom = 'proposition';
insert into public.member_invitations (id, community_id, church_id, email, token_hash, requires_approval, membership_id,
  invited_by_person_id, used_at)
  select id, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'invite-g1@test.local',
    encode(sha256(convert_to(id::text, 'UTF8')), 'hex'), true, 'ae000000-0000-4000-8000-000000000001',
    'ad000000-0000-4000-8000-000000000006', now()
  from an_ids where nom = 'invitation';


-- ---------------------------------------------------------------------------
-- 1. Qui voit quoi
-- ---------------------------------------------------------------------------
select tests.an_login('pasteur@test.local');
select is(tests.an_kinds(), 'department,invitation,role', 'pasteur principal : demande, inscription, proposition');
select is((public.admin_notifications('0c000000-0000-4000-8000-000000000001') ->> 'unread')::int, 3, '... trois non lues');
select ok((select bool_and(e ->> 'detail' is distinct from 'invite-g1@test.local')
  from jsonb_array_elements(public.admin_notifications('0c000000-0000-4000-8000-000000000001') -> 'items') e),
  '... jamais le courriel de l''invitation');
select tests.an_login('adjoint@test.local');
select is(tests.an_kinds(), 'department,invitation', 'pasteur adjoint : pas la proposition de rôle');
select tests.an_login('departement@test.local');
select is(tests.an_kinds(), 'department', 'responsable du département : sa demande seulement');
select tests.an_login('accueil@test.local');
select is(tests.an_kinds(), 'invitation', 'accueil : l''inscription à valider seulement');
select tests.an_login('tresorier@test.local');
select is(tests.an_kinds(), '', 'trésorier : rien');
select tests.an_login('media@test.local');
select is(tests.an_kinds(), '', 'média : rien');
select tests.an_login('tribu@test.local');
select is(tests.an_kinds(), 'absence', 'responsable de tribu : son alerte d''absence');
select tests.an_login('superadmin-test@test.local');
select is(tests.an_kinds(), '', 'une autre communauté : rien');

-- ---------------------------------------------------------------------------
-- 2. Lu, tout lu
-- ---------------------------------------------------------------------------
select tests.an_login('pasteur@test.local');
select lives_ok($$ select public.mark_admin_notification_read('0c000000-0000-4000-8000-000000000001', 'role',
  (select id from an_ids where nom = 'proposition')) $$, 'pasteur : marque la proposition comme lue');
select is((public.admin_notifications('0c000000-0000-4000-8000-000000000001') ->> 'unread')::int, 2, '... deux non lues');
select lives_ok($$ select public.mark_admin_notification_read('0c000000-0000-4000-8000-000000000001', 'role',
  (select id from an_ids where nom = 'proposition')) $$, '... deux fois : sans effet');
select tests.an_login('adjoint@test.local');
select is((public.admin_notifications('0c000000-0000-4000-8000-000000000001') ->> 'unread')::int, 2,
  'la lecture du pasteur ne compte pas pour l''adjoint');
select throws_ok($$ select public.mark_admin_notification_read('0c000000-0000-4000-8000-000000000001', 'role',
  (select id from an_ids where nom = 'proposition')) $$, '42501', null, 'adjoint : un élément hors de sa liste, refusé');
select is(public.mark_all_admin_notifications_read('0c000000-0000-4000-8000-000000000001'), 2, 'adjoint : tout lu (deux)');
select is((public.admin_notifications('0c000000-0000-4000-8000-000000000001') ->> 'unread')::int, 0, '... plus rien de non lu');
select is(jsonb_array_length(public.admin_notifications('0c000000-0000-4000-8000-000000000001') -> 'items'), 2,
  '... les éléments restent dans la liste');
select tests.an_login('tribu@test.local');
select lives_ok($$ select public.mark_all_admin_notifications_read('0c000000-0000-4000-8000-000000000001') $$,
  'responsable de tribu : tout lu');
reset role;
select ok((select read_at is not null from public.notifications where id = (select id from an_ids where nom = 'absence')),
  '... l''alerte d''absence est lue (son propre « lu »)');

-- ---------------------------------------------------------------------------
-- 3. Refusé
-- ---------------------------------------------------------------------------
select tests.an_login('pasteur@test.local');
select throws_ok($$ select * from public.admin_notification_reads $$, '42501', null, 'lecture directe des « lus » : refusée');
reset role;
delete from auth.sessions where id = (select session_id from an_sessions where email = 'pasteur@test.local');
select tests.an_login('pasteur@test.local');
select throws_ok($$ select public.admin_notifications('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'session révoquée : refusé');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.admin_notifications('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'anon : refusé');
reset role;
select is(has_function_privilege('authenticated', 'private.admin_notification_items(uuid)', 'execute'), false,
  'la liste interne n''est pas appelable');

select * from finish();
rollback;
