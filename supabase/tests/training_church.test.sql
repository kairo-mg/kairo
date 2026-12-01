-- V07-12 · Le mode formation. Seul le super admin d'une église réelle l'ouvre (une seule église de formation par
-- communauté) ; il y ajoute un membre qui a un compte (choix b) ; un rôle de formation ne vaut rien dans l'église réelle ;
-- l'église réelle ne voit aucune fiche fictive ; rien ne part (invitation, QR, courriel, notification poussée) ; jamais
-- l'église d'un fidèle ni l'église active d'office. Tout est annulé.
-- Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(29);

create temporary table tc_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on tc_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from tc_sessions;
create function tests.tc_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.tc_sessions where email = p_email),
                          'aal', 'aal2'))::text, true);
end;
$$;
create temporary table tc_ids (nom text primary key, id uuid);
grant select, insert on tc_ids to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Ouvrir
-- ---------------------------------------------------------------------------
select tests.tc_login('pasteur@test.local');
select throws_ok($$ select public.open_training_church('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'le pasteur (pas super admin) : refusé');

select tests.tc_login('superadmin@test.local');
insert into tc_ids select 'formation', public.open_training_church('0a000000-0000-4000-8000-000000000001');
select ok(public.is_training_church((select id from tc_ids where nom = 'formation')), 'super admin : église de formation créée');
select is(public.open_training_church('0a000000-0000-4000-8000-000000000001'), (select id from tc_ids where nom = 'formation'),
  '... une seule par communauté (la deuxième ouverture rend la même)');
reset role;
select is((select count(*)::int from public.memberships m join public.persons p on p.id = m.person_id
  where m.church_id = (select id from tc_ids where nom = 'formation') and p.user_id is null), 20, '... vingt fiches fictives');
select is((select count(*)::int from public.persons p join public.memberships m on m.person_id = p.id
  where m.church_id = (select id from tc_ids where nom = 'formation') and p.user_id is null
    and (p.email is not null or p.phone is not null)), 0,
  '... sans courriel ni téléphone');
select ok((select count(*) from public.attendances where church_id = (select id from tc_ids where nom = 'formation')) > 50,
  '... des présences');
select ok((select count(*) from public.donations where church_id = (select id from tc_ids where nom = 'formation')) > 5,
  '... des dons');

-- L'église active d'office reste l'église réelle ; la formation vient en dernier
select tests.tc_login('superadmin@test.local');
select is((public.admin_context('0a000000-0000-4000-8000-000000000001') ->> 'active_church_id')::uuid,
  '0c000000-0000-4000-8000-000000000001'::uuid, 'église active par défaut : l''église réelle');
select is((public.admin_context('0a000000-0000-4000-8000-000000000001') -> 'churches' -> -1 ->> 'id')::uuid,
  (select id from tc_ids where nom = 'formation'), '... la formation en dernier');
select is(public.admin_context('0a000000-0000-4000-8000-000000000001') -> 'training_church_ids',
  jsonb_build_array((select id from tc_ids where nom = 'formation')), '... et marquée comme telle');
select is((public.admin_context('0a000000-0000-4000-8000-000000000001', (select id from tc_ids where nom = 'formation'))
  -> 'roles') ->> 0, 'super_admin', '... choisie : super admin de la formation');

-- ---------------------------------------------------------------------------
-- 2. Ajouter un membre (choix b) ; un rôle de formation ne vaut rien dans l'église réelle
-- ---------------------------------------------------------------------------
select ok(exists(select 1 from public.training_candidates((select id from tc_ids where nom = 'formation'))
  where person_id = 'ad000000-0000-4000-8000-000000000009'), 'candidats : un fidèle qui a un compte, même sans rôle');
select ok(not exists(select 1 from public.training_candidates((select id from tc_ids where nom = 'formation')) c
  join public.persons p on p.id = c.person_id where p.user_id is null), '... jamais une fiche sans compte');
select lives_ok($$ select public.add_training_member((select id from tc_ids where nom = 'formation'),
  'ad000000-0000-4000-8000-000000000009', 'pastor') $$, 'super admin : ajoute fidele@ comme pasteur de formation');
select throws_ok($$ select public.add_training_member((select id from tc_ids where nom = 'formation'),
  'ad000000-0000-4000-8000-000000000009', 'tribe_leader') $$, '23514', null, '... un rôle de tribu : par l''écran des rôles');
select throws_ok($$ select public.add_training_member('0c000000-0000-4000-8000-000000000001',
  'ad000000-0000-4000-8000-000000000009', 'pastor') $$, '42501', null, '... dans l''église réelle : refusé');

select tests.tc_login('fidele@test.local');
select ok((select bool_and(id = (select id from tc_ids where nom = 'formation'))
  from (select (e ->> 'id')::uuid as id from jsonb_array_elements(
    public.admin_context('0a000000-0000-4000-8000-000000000001') -> 'churches') e) x),
  'fidele@ : administre la formation seulement');
select ok(not public.has_role('0c000000-0000-4000-8000-000000000001', array['pastor']::public.app_role[]),
  '... aucun rôle dans l''église réelle');
select is((select church_id from public.my_home_church('0a000000-0000-4000-8000-000000000001')),
  '0c000000-0000-4000-8000-000000000001'::uuid, '... son espace fidèle reste son église réelle');
select throws_ok($$ select public.add_training_member((select id from tc_ids where nom = 'formation'),
  'ad000000-0000-4000-8000-000000000003', 'welcome') $$, '42501', null, '... pasteur de formation : n''ajoute personne');

-- ---------------------------------------------------------------------------
-- 3. L'église réelle ne voit rien de la formation
-- ---------------------------------------------------------------------------
select tests.tc_login('pasteur@test.local');
select is((select count(*)::int from public.memberships where church_id = (select id from tc_ids where nom = 'formation')), 0,
  'pasteur réel : aucune appartenance de la formation');
select is((select count(*)::int from public.persons p where p.user_id is null and p.first_name = 'Aline'
  and p.last_name in ('Exemple', 'Fictif', 'Essai', 'Modèle', 'Pratique')), 0, '... aucune fiche fictive');
select is((select count(*)::int from public.donations where church_id = (select id from tc_ids where nom = 'formation')), 0,
  '... aucun don de la formation');

-- ---------------------------------------------------------------------------
-- 4. Rien ne part
-- ---------------------------------------------------------------------------
select tests.tc_login('superadmin@test.local');
select throws_ok($$ select public.church_entry_slug((select id from tc_ids where nom = 'formation')) $$, '42501', null,
  'pas de QR d''entrée en formation');
reset role;
select throws_ok($$ insert into public.member_invitations (community_id, church_id, email, token_hash, invited_by_person_id)
  values ('0a000000-0000-4000-8000-000000000001', (select id from tc_ids where nom = 'formation'), 'invite-formation@test.local',
    repeat('a', 64), 'ad000000-0000-4000-8000-000000000004') $$, '42501', null, 'aucune invitation de fidèle');
insert into tc_ids values ('message', gen_random_uuid());
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status, sent_at)
  values ((select id from tc_ids where nom = 'message'), '0a000000-0000-4000-8000-000000000001',
    (select id from tc_ids where nom = 'formation'), 'ad000000-0000-4000-8000-000000000004', 'Essai', 'Texte fictif.',
    '{"cible": "church"}', array['app', 'email', 'push'], 'sent', now());
insert into public.message_recipients (community_id, church_id, message_id, person_id, push_status, email_status)
  values ('0a000000-0000-4000-8000-000000000001', (select id from tc_ids where nom = 'formation'),
    (select id from tc_ids where nom = 'message'), 'ad000000-0000-4000-8000-000000000009', 'pending', 'pending');
select is((select email_status || ',' || push_status from public.message_recipients
  where message_id = (select id from tc_ids where nom = 'message')), 'skipped,skipped', 'annonce : ni courriel ni notification');
insert into tc_ids values ('alerte', gen_random_uuid());
insert into public.absence_alerts (id, community_id, church_id, membership_id, for_person_id, weeks_absent, created_for_date)
  select (select id from tc_ids where nom = 'alerte'), m.community_id, m.church_id, m.id,
    'ad000000-0000-4000-8000-000000000009', 3, current_date
  from public.memberships m join public.persons p on p.id = m.person_id
  where m.church_id = (select id from tc_ids where nom = 'formation') and p.user_id is null limit 1;
-- L'alerte crée sa notification (déclencheur V05-02), qui entre dans la file des notifications poussées
select is((select count(*) filter (where d.status = 'skipped') || '/' || count(*) from public.push_deliveries d
  where d.church_id = (select id from tc_ids where nom = 'formation')),
  (select count(*) || '/' || count(*) from public.push_deliveries d
   where d.church_id = (select id from tc_ids where nom = 'formation')), 'notification poussée : jamais envoyée');
select ok((select count(*) from public.push_deliveries d where d.church_id = (select id from tc_ids where nom = 'formation')) > 0,
  '... (l''alerte a bien produit des notifications)');
select tests.tc_login('superadmin@test.local');
select is((select count(*)::int from public.role_change_recipients((select id from tc_ids where nom = 'formation'),
  'ad000000-0000-4000-8000-000000000009')), 0, 'avis de changement de rôle : aucun destinataire');

select * from finish();
rollback;
