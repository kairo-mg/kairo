-- Socle de la planche (3 décembre 2026) · icône des départements, lien WhatsApp des tribus (tribe_links), et ce que
-- l'espace fidèle en reçoit. Autorisé, refusé, isolation. Comptes (seed.sql) : superadmin@ (super admin), pasteur@
-- (pasteur principal), adjoint@ (pasteur, pas principal), accueil-fidele@ (« Lecteur », appartenance ae000003…01),
-- media@ (ae000000…08), superadmin-test@ (autre communauté). Tribus fictives d1…01 et
-- d1…02, département df…01. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(22);

create temporary table ps_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on ps_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from ps_sessions;
create function tests.ps_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.ps_sessions where email = p_email)))::text, true);
end;
$$;

-- Lecteur devient membre active de la Tribu 1 (seed : fidele@ y est déjà, media@ est dans la Tribu 2). Le responsable
-- de la Tribu 1, le temps de ce test : media@ (ae000000…08).
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000003-0000-4000-8000-000000000001',
   'tribe', 'd1000000-0000-4000-8000-000000000001', 'active');
insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000008',
   'tribe_leader', 'tribe', 'd1000000-0000-4000-8000-000000000001', false);

-- ---------------------------------------------------------------------------
-- L'icône d'un département
-- ---------------------------------------------------------------------------
select tests.ps_login('superadmin@test.local');
select lives_ok($$ select public.set_group_presentation('department', 'df000000-0000-4000-8000-000000000001', 'music', null) $$,
  'le super admin choisit l''icône d''un département');
select is((select icon from public.departments where id = 'df000000-0000-4000-8000-000000000001'), 'music', 'icône enregistrée');
select throws_ok($$ select public.set_group_presentation('department', 'df000000-0000-4000-8000-000000000001', 'guitare', null) $$,
  '23514', null, 'refusé : une icône hors de la liste fermée');
select lives_ok($$ select public.set_group_presentation('department', 'df000000-0000-4000-8000-000000000001', null, null) $$,
  'l''icône peut être retirée');
select tests.ps_login('adjoint@test.local');
select throws_ok($$ select public.set_group_presentation('department', 'df000000-0000-4000-8000-000000000001', 'door', null) $$,
  '42501', null, 'refusé : un pasteur qui n''est pas principal ne change pas l''icône');
select tests.ps_login('pasteur@test.local');
select lives_ok($$ select public.set_group_presentation('department', 'df000000-0000-4000-8000-000000000001', 'door', null) $$,
  'le pasteur principal choisit l''icône');

-- ---------------------------------------------------------------------------
-- Le lien WhatsApp d'une tribu
-- ---------------------------------------------------------------------------
select tests.ps_login('media@test.local');
select lives_ok($$ select public.set_group_presentation('tribe', 'd1000000-0000-4000-8000-000000000001', null,
                   'https://chat.whatsapp.com/AbCdEfGhIj12345') $$,
  'le responsable de la tribu enregistre le lien de SA tribu');
select throws_ok($$ select public.set_group_presentation('tribe', 'd1000000-0000-4000-8000-000000000002', null,
                   'https://chat.whatsapp.com/AbCdEfGhIj12345') $$,
  '42501', null, 'refusé : le responsable d''une tribu ne touche pas au lien d''une autre');
select tests.ps_login('superadmin@test.local');
select throws_ok($$ select public.set_group_presentation('tribe', 'd1000000-0000-4000-8000-000000000002', null,
                   'https://exemple.test/groupe') $$,
  '23514', null, 'refusé : un lien qui n''est pas une invitation WhatsApp');
select lives_ok($$ select public.set_group_presentation('tribe', 'd1000000-0000-4000-8000-000000000002', null,
                   'https://chat.whatsapp.com/ZyXwVuTsRq98765') $$,
  'le super admin enregistre le lien d''une autre tribu');
select is((select count(*)::integer from public.tribe_links where church_id = '0c000000-0000-4000-8000-000000000001'), 2,
  'l''administration lit les liens des tribus');

-- Lecture : seulement les membres de la tribu (et son responsable, l'administration)
select tests.ps_login('accueil-fidele@test.local', 'aal1');
select is((select array_agg(whatsapp_url) from public.tribe_links),
  array['https://chat.whatsapp.com/AbCdEfGhIj12345'], 'un membre ne lit que le lien de SA tribu');
select is(public.fidele_eglise('0a000000-0000-4000-8000-000000000001') #>> '{tribe,whatsapp}',
  'https://chat.whatsapp.com/AbCdEfGhIj12345', 'l''écran « Mon église » donne le lien de sa tribu');
select is(
  (select x ->> 'icon' from jsonb_array_elements(public.fidele_eglise('0a000000-0000-4000-8000-000000000001') -> 'departments') x
   where x ->> 'id' = 'df000000-0000-4000-8000-000000000001'),
  'door', 'et l''icône de chaque département');
select throws_ok($$ insert into public.tribe_links (community_id, church_id, tribe_id, whatsapp_url) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'd1000000-0000-4000-8000-000000000003',
   'https://chat.whatsapp.com/AbCdEfGhIj12345') $$,
  '42501', null, 'refusé : personne n''écrit directement dans tribe_links');
select tests.ps_login('superadmin-test@test.local');
select is((select count(*)::integer from public.tribe_links), 0,
  'isolation : rien de Vases d''honneur pour une autre communauté');

-- Un lien vide retire le lien ; une tribu archivée est refusée
select tests.ps_login('media@test.local');
select lives_ok($$ select public.set_group_presentation('tribe', 'd1000000-0000-4000-8000-000000000001', null, '  ') $$,
  'un lien vide retire le lien');
select tests.clear_authentication();
select is((select count(*)::integer from public.tribe_links where tribe_id = 'd1000000-0000-4000-8000-000000000001'), 0,
  'le lien est retiré');
update public.tribes set archived_at = now() where id = 'd1000000-0000-4000-8000-000000000002';
select tests.ps_login('superadmin@test.local');
select throws_ok($$ select public.set_group_presentation('tribe', 'd1000000-0000-4000-8000-000000000002', null,
                   'https://chat.whatsapp.com/ZyXwVuTsRq98765') $$,
  'P0002', null, 'refusé : une tribu archivée');

-- Refusé : sans session active, sans connexion ; droits
select tests.clear_authentication();
set local role anon;
select throws_ok($$ select public.set_group_presentation('department', 'df000000-0000-4000-8000-000000000001', 'music', null) $$,
  '42501', null, 'refusé : un visiteur non connecté');
reset role;
select is(has_function_privilege('service_role', 'public.set_group_presentation(text, uuid, text, text)', 'execute'), false,
  'GRANT explicite : authenticated seulement');
select is(has_table_privilege('anon', 'public.tribe_links', 'select'), false, 'tribe_links : rien pour anon');

select * from finish();
rollback;
