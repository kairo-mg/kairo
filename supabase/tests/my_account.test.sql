-- Lot G2 · my_sensitive_reads : la personne voit SES lectures sensibles (un nombre par sorte et par jour), jamais celles
-- des autres ; refusé sans session, anon. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(6);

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

select * from finish();
rollback;
