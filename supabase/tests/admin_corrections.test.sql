-- Lot H2 · Les corrections de l'administration. Autorisé et refusé pour chacune : annonces (l'auteur seulement),
-- groupes (restaurer : super admin, pasteur principal ; retirer d'un département : son responsable, le pasteur, le super
-- admin), cultes (pasteur, super admin), précisions des visites (qui lit les visites ; table illisible directement).
-- Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(42);

create temporary table co_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on co_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from co_sessions;
create function tests.co_login(p_email text) returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.co_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table co_ids (nom text primary key, id uuid);
grant select, insert on co_ids to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Annonces : « Repas communautaire (fictif) » (a1…01), envoyée par pasteur@ à toute l'église
-- ---------------------------------------------------------------------------
select tests.co_login('adjoint@test.local');
select throws_ok($$ select public.edit_sent_message('a1000000-0000-4000-8000-000000000001', 'X', 'Y') $$, '42501', null,
  'un autre pasteur ne corrige pas l''annonce de l''auteur');
select throws_ok($$ select public.withdraw_message('a1000000-0000-4000-8000-000000000001') $$, '42501', null,
  '... ni ne la retire');
select tests.co_login('pasteur@test.local');
select throws_ok($$ select public.edit_sent_message('a1000000-0000-4000-8000-000000000001', '   ', 'Y') $$, '23514', null,
  'un titre vide : refusé');
select lives_ok($$ select public.edit_sent_message('a1000000-0000-4000-8000-000000000001', ' Repas reporté (fictif) ',
  'Le repas est reporté.') $$, 'l''auteur corrige son annonce');
select is((select title || '|' || (edited_at is not null)::text from public.messages
  where id = 'a1000000-0000-4000-8000-000000000001'), 'Repas reporté (fictif)|true', '... titre enregistré, marquée corrigée');
select is((select edited_at is not null from public.my_sent_messages('0c000000-0000-4000-8000-000000000001')
  where id = 'a1000000-0000-4000-8000-000000000001'), true, '... sa liste le montre');
select tests.co_login('accueil-fidele@test.local');
select is((select title from public.my_messages('0a000000-0000-4000-8000-000000000001')
  where id = 'a1000000-0000-4000-8000-000000000001'), 'Repas reporté (fictif)', 'le fidèle lit la version corrigée');
select tests.co_login('pasteur@test.local');
select lives_ok($$ select public.withdraw_message('a1000000-0000-4000-8000-000000000001') $$, 'l''auteur retire son annonce');
select tests.co_login('accueil-fidele@test.local');
select is((select count(*)::int from public.my_messages('0a000000-0000-4000-8000-000000000001')
  where id = 'a1000000-0000-4000-8000-000000000001'), 0, '... le fidèle ne la voit plus');
reset role;
select ok((select archived_at is not null from public.messages where id = 'a1000000-0000-4000-8000-000000000001'),
  '... archivée, pas effacée');
select tests.co_login('pasteur@test.local');
select throws_ok($$ select public.withdraw_message('a1000000-0000-4000-8000-000000000001') $$, '42501', null,
  'une annonce déjà retirée : refusé');

-- ---------------------------------------------------------------------------
-- 2. Groupes : fidele@ (ae…09) dans « Chantres (fictif) » (df…01, responsable : departement@)
-- ---------------------------------------------------------------------------
reset role;
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
          'ae000000-0000-4000-8000-000000000009', 'department', 'df000000-0000-4000-8000-000000000001', 'active');
select tests.co_login('media@test.local');
select throws_ok($$ select public.remove_department_member('ae000000-0000-4000-8000-000000000009',
  'df000000-0000-4000-8000-000000000001') $$, '42501', null, 'média : retirer un membre, refusé');
select tests.co_login('tribu@test.local');
select throws_ok($$ select public.remove_department_member('ae000000-0000-4000-8000-000000000009',
  'df000000-0000-4000-8000-000000000001') $$, '42501', null, 'un responsable de tribu : refusé');
select tests.co_login('departement@test.local');
select lives_ok($$ select public.remove_department_member('ae000000-0000-4000-8000-000000000009',
  'df000000-0000-4000-8000-000000000001') $$, 'le responsable du département retire le membre');
reset role;
select is((select status from public.group_members where membership_id = 'ae000000-0000-4000-8000-000000000009'
  and group_id = 'df000000-0000-4000-8000-000000000001' order by created_at desc limit 1), 'left',
  '... la ligne passe à « parti » (l''historique reste)');
select tests.co_login('departement@test.local');
select throws_ok($$ select public.remove_department_member('ae000000-0000-4000-8000-000000000009',
  'df000000-0000-4000-8000-000000000001') $$, '42501', null, 'déjà retiré : refusé');

-- Restaurer un groupe archivé (Tribu 3, sans responsable)
select tests.co_login('superadmin@test.local');
select lives_ok($$ select public.archive_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$, 'super admin : archive');
select tests.co_login('adjoint@test.local');
select throws_ok($$ select public.restore_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$, '42501', null,
  'un pasteur adjoint ne restaure pas un groupe');
select tests.co_login('pasteur@test.local');
select lives_ok($$ select public.restore_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$,
  'le pasteur principal restaure la tribu');
reset role;
select ok((select archived_at is null from public.tribes where id = 'd1000000-0000-4000-8000-000000000003'), '... active');
select tests.co_login('pasteur@test.local');
select throws_ok($$ select public.restore_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$, '42501', null,
  'un groupe déjà actif : refusé');
select tests.co_login('superadmin@test.local');
select lives_ok($$ select public.archive_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$, '... archivée de nouveau');
reset role;
insert into public.tribes (community_id, church_id, name)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Tribu 3');
select tests.co_login('superadmin@test.local');
select throws_ok($$ select public.restore_group('tribe', 'd1000000-0000-4000-8000-000000000003') $$, '23505', null,
  'une tribu active porte déjà ce nom : refusé');

-- ---------------------------------------------------------------------------
-- 3. Cultes : un type et une série archivés, restaurés
-- ---------------------------------------------------------------------------
reset role;
insert into co_ids values ('type', gen_random_uuid()), ('serie', gen_random_uuid()), ('date1', gen_random_uuid()),
  ('date2', gen_random_uuid());
insert into public.service_types (id, community_id, church_id, name)
  select id, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'Veillée (fictive)'
  from co_ids where nom = 'type';
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
  audience, location)
  select (select id from co_ids where nom = 'serie'), '0a000000-0000-4000-8000-000000000001',
    '0c000000-0000-4000-8000-000000000001', (select id from co_ids where nom = 'type'), 'Veillée (fictive)',
    '2030-03-01 19:00', 90, 'church', 'Salle';
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
  occurrence_at, audience, location)
  select (select id from co_ids where nom = d), '0a000000-0000-4000-8000-000000000001',
    '0c000000-0000-4000-8000-000000000001', (select id from co_ids where nom = 'serie'),
    (select id from co_ids where nom = 'type'), 'Veillée (fictive)', t, t + interval '90 minutes', t, 'church', 'Salle'
  from (values ('date1', timestamptz '2030-03-01 19:00-05'), ('date2', timestamptz '2030-03-08 19:00-05')) as x(d, t);
select tests.co_login('pasteur@test.local');
select lives_ok($$ select public.archive_service((select id from co_ids where nom = 'date1'), true) $$,
  'pasteur : archive toute la série');
select lives_ok($$ select public.archive_service_type((select id from co_ids where nom = 'type')) $$, '... puis le type');
select is((select count(*)::int from public.archived_services('0c000000-0000-4000-8000-000000000001')
  where id in (select id from co_ids)), 3, '... la liste des archives montre le type et les deux dates');
select tests.co_login('media@test.local');
select throws_ok($$ select public.restore_service((select id from co_ids where nom = 'date1')) $$, '42501', null,
  'média : restaurer un culte, refusé');
select throws_ok($$ select * from public.archived_services('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  'média : la liste des archives, refusée');
select tests.co_login('pasteur@test.local');
select lives_ok($$ select public.restore_service_type((select id from co_ids where nom = 'type')) $$, 'restaure le type');
select lives_ok($$ select public.restore_service((select id from co_ids where nom = 'date1')) $$,
  'restaure le culte : la série revient avec lui');
reset role;
select is((select count(*)::int from public.services where id in (select id from co_ids) and archived_at is null), 2,
  '... les deux dates archivées avec lui sont actives');

-- ---------------------------------------------------------------------------
-- 4. Visites : une précision, journal sans réécriture
-- ---------------------------------------------------------------------------
select tests.co_login('pasteur@test.local');
insert into co_ids select 'visite', public.create_pastoral_visit('ae000000-0000-4000-8000-000000000009', 'call',
  current_date, 'Appel fictif.');
select throws_ok($$ select public.add_pastoral_visit_addendum((select id from co_ids where nom = 'visite'), '  ') $$,
  '23514', null, 'une précision vide : refusée');
select lives_ok($$ select public.add_pastoral_visit_addendum((select id from co_ids where nom = 'visite'),
  'Précision fictive.') $$, 'le pasteur ajoute une précision');
select is((select addenda->0->>'body' from public.read_pastoral_visits('ae000000-0000-4000-8000-000000000009')
  where id = (select id from co_ids where nom = 'visite')), 'Précision fictive.', '... lue avec la visite');
select tests.co_login('media@test.local');
select throws_ok($$ select public.add_pastoral_visit_addendum((select id from co_ids where nom = 'visite'), 'X') $$,
  '42501', null, 'média : refusé');
select throws_ok($$ select * from public.pastoral_visit_addenda $$, '42501', null, 'les précisions : illisibles directement');
reset role;
select ok(exists(select 1 from public.audit_log where table_name = 'pastoral_visit_addenda' and masked),
  'la précision est journalisée, masquée');

-- ---------------------------------------------------------------------------
-- 5. Dons : corriger (le trésorier), sans changer le donateur
-- ---------------------------------------------------------------------------
select tests.co_login('tresorier@test.local');
insert into co_ids select 'don', public.record_donation('0c000000-0000-4000-8000-000000000001',
  'd0c00000-0000-4000-8000-000000000001', 'd0d00000-0000-4000-8000-000000000001', 2500, current_date - 1, null,
  'ad000000-0000-4000-8000-000000000009');
select lives_ok($$ select public.correct_donation((select id from co_ids where nom = 'don'),
  'd0c00000-0000-4000-8000-000000000002', 'd0d00000-0000-4000-8000-000000000002', 3000, current_date - 2) $$,
  'le trésorier corrige le don');
reset role;
select is((select amount_cents || '|' || (category_id = 'd0c00000-0000-4000-8000-000000000002')::text || '|' ||
  (person_id = 'ad000000-0000-4000-8000-000000000009')::text from public.donations
  where id = (select id from co_ids where nom = 'don')), '3000|true|true', '... montant et catégorie changés, donateur gardé');
select tests.co_login('tresorier@test.local');
select is((select category_id from public.donation_register('0c000000-0000-4000-8000-000000000001', current_date - 30,
  current_date) where id = (select id from co_ids where nom = 'don')), 'd0c00000-0000-4000-8000-000000000002'::uuid,
  'le registre rend la catégorie de la ligne');
select throws_ok($$ select public.correct_donation((select id from co_ids where nom = 'don'),
  'd0c00000-0000-4000-8000-000000000002', 'd0d00000-0000-4000-8000-000000000002', 0, current_date) $$, null, null,
  'un montant nul : refusé');
select tests.co_login('pasteur@test.local');
select throws_ok($$ select public.correct_donation((select id from co_ids where nom = 'don'),
  'd0c00000-0000-4000-8000-000000000001', 'd0d00000-0000-4000-8000-000000000001', 100, current_date) $$, '42501', null,
  'le pasteur ne corrige pas un don');

select * from finish();
rollback;
