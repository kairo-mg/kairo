-- Lot G2 · my_sensitive_reads : la personne voit SES lectures sensibles (un nombre par sorte et par jour), jamais celles
-- des autres ; refusé sans session, anon. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(10);

create temporary table ma_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on ma_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from ma_sessions;
create function tests.ma_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.ma_sessions where email = p_email)))::text, true);
end;
$$;

-- Deux lectures sensibles du pasteur (ad…02), une de l'adjoint (ad…03), à Saint-Hyacinthe
insert into public.audit_log (community_id, church_id, actor_person_id, actor_db_role, table_name, row_id, action, masked)
values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002',
   'authenticated', 'pastoral_notes', gen_random_uuid(), 'read_sensitive', true),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000002',
   'authenticated', 'pastoral_notes', gen_random_uuid(), 'read_sensitive', true),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000003',
   'authenticated', 'pastoral_visits', gen_random_uuid(), 'read_sensitive', true);

select tests.ma_login('pasteur@test.local');
select is((select sum(reads)::int from public.my_sensitive_reads('0c000000-0000-4000-8000-000000000001')
  where kind = 'pastoral_notes' and day = (now() at time zone 'UTC')::date), 2, 'pasteur : ses deux lectures du jour');
select is((select count(*)::int from public.my_sensitive_reads('0c000000-0000-4000-8000-000000000001')
  where kind = 'pastoral_visits'), 0, '... jamais celles de l''adjoint');
select tests.ma_login('adjoint@test.local');
select is((select sum(reads)::int from public.my_sensitive_reads('0c000000-0000-4000-8000-000000000001')), 1,
  'adjoint : la sienne seulement');
select tests.ma_login('superadmin-test@test.local');
select throws_ok($$ select * from public.my_sensitive_reads('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'une autre communauté : refusé');
reset role;
delete from auth.sessions where id = (select session_id from ma_sessions where email = 'pasteur@test.local');
select tests.ma_login('pasteur@test.local');
select throws_ok($$ select * from public.my_sensitive_reads('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'session révoquée : refusé');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select * from public.my_sensitive_reads('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'anon : refusé');
reset role;

-- Lot E4 · revoke_my_device : un fidèle (sans double authentification) déconnecte un de SES autres appareils
reset role;
create temporary table ma_autre as select gen_random_uuid() as id;
grant select on ma_autre to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select a.id, s.user_id, 'aal1', now(), now() from ma_autre a, ma_sessions s where s.email = 'fidele@test.local';
update auth.sessions set aal = 'aal1' where id = (select session_id from ma_sessions where email = 'fidele@test.local');
select tests.ma_login('media@test.local');
select throws_ok($$ select public.revoke_my_device((select id from ma_autre)) $$, '42501', null,
  'l''appareil d''un autre compte : refusé (introuvable)');
select tests.ma_login('fidele@test.local');
select throws_ok($$ select public.revoke_my_device((select session_id from ma_sessions where email = 'fidele@test.local')) $$,
  '23514', null, 'cet appareil-ci : par « Se déconnecter »');
select lives_ok($$ select public.revoke_my_device((select id from ma_autre)) $$, 'fidèle : déconnecte son autre appareil');
reset role;
select is((select count(*)::int from auth.sessions where id = (select id from ma_autre)), 0, '... la session n''existe plus');

select * from finish();
rollback;
