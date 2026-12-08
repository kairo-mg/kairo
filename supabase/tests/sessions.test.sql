-- V02-16 · Les appareils connectés : chacun voit SES sessions, déconnecte un de SES autres appareils (aal2), jamais
-- celui d'un autre compte ; une session déconnectée n'est plus active.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(12);

-- Trois sessions : deux appareils du pasteur (ab…02), un de l'accueil (ab…06)
insert into auth.sessions (id, user_id, created_at, updated_at, user_agent, aal) values
  ('5e000000-0000-4000-8000-000000000001', 'ab000000-0000-4000-8000-000000000002', now() - interval '2 days', now() - interval '1 hour',
   'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', 'aal2'),
  ('5e000000-0000-4000-8000-000000000002', 'ab000000-0000-4000-8000-000000000002', now() - interval '1 day', now(),
   'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'aal2'),
  ('5e000000-0000-4000-8000-000000000003', 'ab000000-0000-4000-8000-000000000006', now(), now(), 'Firefox', 'aal2');

select is(has_function_privilege('anon', 'public.my_sessions()', 'execute'), false, 'anon ne liste aucune session');
select is(has_function_privilege('anon', 'public.revoke_my_session(uuid)', 'execute'), false, 'anon ne déconnecte rien');

-- Le pasteur, depuis son ordinateur (session …01)
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"ab000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2","session_id":"5e000000-0000-4000-8000-000000000001"}', true);

select results_eq($$ select id from public.my_sessions() order by created_at $$,
  array['5e000000-0000-4000-8000-000000000001'::uuid, '5e000000-0000-4000-8000-000000000002'::uuid],
  'il voit SES deux appareils, pas celui de l''accueil');
select results_eq($$ select id from public.my_sessions() where is_current $$,
  array['5e000000-0000-4000-8000-000000000001'::uuid], '« cet appareil » est bien celui du jeton');
select is(public.my_session_is_active(), true, 'sa session est active');
select throws_ok($$ select public.revoke_my_session('5e000000-0000-4000-8000-000000000001') $$,
  '23514', null, 'cet appareil ne se déconnecte pas ici (« Se déconnecter »)');
select throws_ok($$ select public.revoke_my_session('5e000000-0000-4000-8000-000000000003') $$,
  'P0002', null, 'l''appareil d''un AUTRE compte : introuvable, rien n''est supprimé');
select lives_ok($$ select public.revoke_my_session('5e000000-0000-4000-8000-000000000002') $$,
  'il déconnecte son téléphone');
select results_eq($$ select id from public.my_sessions() $$,
  array['5e000000-0000-4000-8000-000000000001'::uuid], 'il ne reste que cet appareil');

-- Le téléphone déconnecté : son jeton (encore valable) ne correspond plus à aucune session
select set_config('request.jwt.claims',
  '{"sub":"ab000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2","session_id":"5e000000-0000-4000-8000-000000000002"}', true);
select is(public.my_session_is_active(), false, 'le téléphone déconnecté n''a plus de session active');

-- En aal1 (mot de passe seulement) : pas de déconnexion à distance
select set_config('request.jwt.claims',
  '{"sub":"ab000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal1","session_id":"5e000000-0000-4000-8000-000000000001"}', true);
select throws_ok($$ select public.revoke_my_session('5e000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'aal1 : refusé');
reset role;
select set_config('request.jwt.claims', '', true);

select ok(exists (select 1 from auth.sessions where id = '5e000000-0000-4000-8000-000000000003'),
  'la session de l''accueil est intacte');

select * from finish();
rollback;
