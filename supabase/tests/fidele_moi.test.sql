-- Lot P2 (suite) · P2-06 · fidele_moi : l'écran « Moi » de l'espace fidèle en un appel. Autorisé, refusé, isolation
-- entre communautés. Comptes (seed.sql) : accueil-fidele@ (« Lecteur », Saint-Hyacinthe 0c…01, église d'origine),
-- fidele-test@ (Église test, autre communauté). Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(12);

create temporary table fm_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on fm_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from fm_sessions;
create function tests.fm_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.fm_sessions where email = p_email)))::text, true);
end;
$$;

-- Autorisé : les mêmes réponses que les trois fonctions que fidele_moi compose
select tests.fm_login('accueil-fidele@test.local');
create temporary table fm as select public.fidele_moi('0a000000-0000-4000-8000-000000000001') as a;
grant select on fm to authenticated;
select is((select a ->> 'church_id' from fm), '0c000000-0000-4000-8000-000000000001', 'SON église d''origine');
select is((select a -> 'member_card' ->> 'first_name' from fm), 'Lecteur', 'la carte de la personne connectée');
select is((select a -> 'member_card' from fm),
  (select to_jsonb(c) from public.my_member_card('0c000000-0000-4000-8000-000000000001') c limit 1),
  'la carte, identique à my_member_card');
select is(
  (select array_agg(x ->> 'church_id' order by o) from fm, jsonb_array_elements(a -> 'email_preferences') with ordinality e(x, o)),
  (select array_agg(p.church_id::text) from public.my_email_preferences('0a000000-0000-4000-8000-000000000001') p),
  'les courriels d''annonces, dans l''ordre de my_email_preferences');
select is((select jsonb_array_length(a -> 'absence_churches') from fm),
  (select count(*)::integer from public.my_absence_churches('0a000000-0000-4000-8000-000000000001')),
  'les églises où signaler une absence, comme my_absence_churches');

-- Sans appartenance active : pas de carte
select tests.clear_authentication();
update public.memberships set archived_at = now() where person_id = 'ad000003-0000-4000-8000-000000000001';
select tests.fm_login('accueil-fidele@test.local');
select results_eq(
  $$ select a -> 'church_id', a -> 'member_card'
     from (select public.fidele_moi('0a000000-0000-4000-8000-000000000001') as a) x $$,
  $$ values ('null'::jsonb, 'null'::jsonb) $$,
  'sans appartenance : ni église ni carte');

-- Isolation entre communautés
select is(public.fidele_moi('0a000000-0000-4000-8000-000000000002'), null,
  'isolation : rien de l''Église test pour une personne de Vases d''honneur');
select tests.fm_login('fidele-test@test.local');
select is(public.fidele_moi('0a000000-0000-4000-8000-000000000001'), null,
  'isolation : rien de Vases d''honneur pour une personne de l''Église test');

-- Refusé
select tests.clear_authentication();
update auth.sessions set not_after = now() - interval '1 minute'
  where id = (select session_id from fm_sessions where email = 'fidele-test@test.local');
select tests.fm_login('fidele-test@test.local');
select is(public.fidele_moi('0a000000-0000-4000-8000-000000000002'), null,
  'refusé : une session révoquée ne rend rien, pas même la carte');
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.fidele_moi('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'refusé : un visiteur non connecté n''a pas le droit d''appeler la fonction');
reset role;
select is(has_function_privilege('service_role', 'public.fidele_moi(uuid)', 'execute'), false,
  'GRANT explicite : authenticated seulement');
select is((select prosecdef from pg_proc where oid = 'public.fidele_moi(uuid)'::regprocedure), false,
  'SECURITY INVOKER : aucun droit nouveau, la RLS de la personne s''applique');

select * from finish();
rollback;
