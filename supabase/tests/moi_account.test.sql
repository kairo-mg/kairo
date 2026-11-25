-- Lot 26 · « Moi » : enregistrés et fiche (V06-25), parcours (V06-22), réglages de la personne (V06-26 : anniversaire,
-- téléchargement des données, suppression du compte). Personnes fictives ; tout est annulé à la fin.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(48);

create temporary table lot26_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot26_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal1', now(), now() from lot26_sessions;
create function tests.lot26_login(p_email text, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot26_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table lot26_ids (cle text primary key, id uuid);
grant select, insert on lot26_ids to authenticated;
create temporary table lot26_jour as
  select public.leap_day_of_year((now() at time zone 'America/Toronto')::date)::integer as jour;
grant select on lot26_jour to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Enregistrés (V06-25)
-- ---------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.saved_items'::regclass), 'RLS : enregistrés');
select tests.lot26_login('moi-fidele@test.local');
select lives_ok($$ insert into lot26_ids select 'verset', public.save_item('0c000000-0000-4000-8000-000000000003', 'verse',
  (select jour from lot26_jour)) $$, 'enregistrer le verset du jour');
select is(public.save_item('0c000000-0000-4000-8000-000000000003', 'verse', (select jour from lot26_jour)),
  (select id from lot26_ids where cle = 'verset'), 'enregistrer deux fois : le même élément, sans doublon');
select throws_ok($$ select public.save_item('0c000000-0000-4000-8000-000000000003', 'verse', 400) $$,
  '23514', null, 'un verset inconnu : refusé');
select lives_ok($$ insert into lot26_ids select 'programme', public.save_item('0c000000-0000-4000-8000-000000000003', 'service',
  null, null, 'a7200005-0000-4000-8000-000000000001') $$, 'enregistrer un programme de toute l''église');
select throws_ok($$ select public.save_item('0c000000-0000-4000-8000-000000000003', 'message', null,
  'a1000000-0000-4000-8000-000000000001') $$, '42501', null, 'un message qu''on n''a pas reçu : refusé');
select throws_ok($$ select public.save_item('0c000000-0000-4000-8000-000000000001', 'verse', (select jour from lot26_jour)) $$,
  '42501', null, 'une église dont on n''est pas membre : refusé');
select is((select count(*)::integer from public.my_saved_items('0c000000-0000-4000-8000-000000000003')), 2,
  'mes enregistrés : le verset et le programme');
select is((select title from public.my_saved_items('0c000000-0000-4000-8000-000000000003') where kind = 'service'),
  'Culte de célébration (fictif)', '... avec de quoi les afficher');
select throws_ok($$ insert into public.saved_items (community_id, church_id, person_id, kind, message_id)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
          'ad000012-0000-4000-8000-000000000001', 'message', 'a1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'aucune écriture directe');
select tests.clear_authentication();

select tests.lot26_login('accueil-fidele@test.local');
select lives_ok($$ select public.save_item('0c000000-0000-4000-8000-000000000001', 'message', null,
  'a1000000-0000-4000-8000-000000000001') $$, 'un message reçu : enregistré');
select is((select count(*)::integer from public.saved_items), 1, 'chacun ne lit que ses enregistrés');
select throws_ok($$ select public.unsave_item((select id from lot26_ids where cle = 'verset')) $$,
  '42501', null, 'retirer l''enregistré d''un autre : refusé');
select tests.clear_authentication();

select tests.lot26_login('moi-fidele@test.local');
select lives_ok($$ select public.unsave_item((select id from lot26_ids where cle = 'verset')) $$, 'retirer le sien');
select is((select count(*)::integer from public.saved_items), 1, '... il n''y est plus');
select tests.clear_authentication();
select ok(exists (select 1 from public.audit_log where table_name = 'saved_items' and action = 'delete'),
  'le retrait est journalisé');
select tests.lot26_login('moi-fidele@test.local');

-- ---------------------------------------------------------------------------
-- 2. Le parcours (V06-22)
-- ---------------------------------------------------------------------------
select results_eq($$ select status::text, has_tribe, departments, array_length(last_weeks, 1)
  from public.my_journey('0c000000-0000-4000-8000-000000000003') $$,
  $$ values ('assembly', true, 0, 12) $$, 'mon parcours : statut, tribu, départements, 12 semaines');
select is((select month_sundays from public.my_journey('0c000000-0000-4000-8000-000000000003')),
  (select count(*)::integer from generate_series(date_trunc('month', now() at time zone 'America/Toronto')::date,
    (now() at time zone 'America/Toronto')::date, interval '1 day') d where extract(isodow from d) = 7),
  'les dimanches passés du mois, fuseau de l''église');
select is_empty($$ select * from public.my_journey('0c000000-0000-4000-8000-000000000001') $$,
  'une autre église : rien');
select tests.clear_authentication();

select tests.lot26_login('serie-fidele@test.local');
select ok((select month_presences <= month_sundays and 'present' = any (last_weeks)
  from public.my_journey('0c000000-0000-4000-8000-000000000003')), 'les présences du mois viennent des présences pointées');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. La fiche modifiable (V06-25)
-- ---------------------------------------------------------------------------
select tests.lot26_login('moi-fidele@test.local');
select results_eq($$ select first_name, phone, tribe, email from public.my_profile('0c000000-0000-4000-8000-000000000003') $$,
  $$ values ('Espérance', '+1 450 555 0199', 'Tribu Nord (fictive)', 'moi-fidele@test.local') $$, 'ma fiche');
select lives_ok($$ select public.update_my_profile('0a000000-0000-4000-8000-000000000001', ' Espérance ', 'Exemple',
  'female', '1991-04-15', '+1 450 555 0123') $$, 'je modifie ma fiche');
select results_eq($$ select first_name, last_name, birth_date, phone from public.my_profile('0c000000-0000-4000-8000-000000000003') $$,
  $$ values ('Espérance', 'Exemple', date '1991-04-15', '+1 450 555 0123') $$, '... enregistrée');
select throws_ok($$ select public.update_my_profile('0a000000-0000-4000-8000-000000000001', 'Espérance', 'Exemple',
  'autre', null, null) $$, '23514', null, 'un sexe hors liste : refusé');
select throws_ok($$ select public.update_my_profile('0a000000-0000-4000-8000-000000000001', 'Espérance', 'Exemple',
  null, current_date + 1, null) $$, '23514', null, 'une naissance dans le futur : refusée');
select throws_ok($$ select public.update_my_profile('0a000000-0000-4000-8000-000000000001', '', 'Exemple', null, null, null) $$,
  '23514', null, 'un prénom vide : refusé');
select throws_ok($$ update public.persons set first_name = 'Pirate' where id = 'ad000012-0000-4000-8000-000000000002' $$,
  '42501', null, 'aucune écriture directe sur une fiche');
select tests.clear_authentication();
select is((select first_name from public.persons where id = 'ad000012-0000-4000-8000-000000000002'), 'Partante',
  'la fiche d''une autre personne n''a pas changé');
select ok(exists (select 1 from public.audit_log where table_name = 'persons' and row_id = 'ad000012-0000-4000-8000-000000000001'
  and action = 'update'), 'la modification est journalisée');

select tests.lot26_login('fidele-test@test.local');
select throws_ok($$ select public.update_my_profile('0a000000-0000-4000-8000-000000000001', 'Pirate', 'Test', null, null, null) $$,
  '42501', null, 'une autre communauté : refusé');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Qui voit mon anniversaire (V06-26) : « personne » arrête le rappel aux responsables (V06-10)
-- ---------------------------------------------------------------------------
update kairo.community_modules set enabled = true where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'birthdays';
update public.persons set birth_date = make_date(1990, extract(month from now() at time zone 'America/Toronto')::integer,
  least(extract(day from now() at time zone 'America/Toronto')::integer, 28))
where email = 'fidele@test.local';
select tests.lot26_login('fidele@test.local');
select lives_ok($$ select public.set_my_birthday_visibility('0a000000-0000-4000-8000-000000000001', 'nobody') $$,
  'je choisis : personne');
select throws_ok($$ select public.set_my_birthday_visibility('0a000000-0000-4000-8000-000000000001', 'tous') $$,
  '23514', null, 'une valeur hors liste : refusée');
select tests.clear_authentication();
create temporary table lot26_midi as
  select (date_trunc('day', now() at time zone 'America/Toronto') + interval '12 hours') at time zone 'America/Toronto' as midi;
select public.generate_birthday_reminders((select midi from lot26_midi))
  where extract(day from now() at time zone 'America/Toronto') <= 28;
select is((select count(*)::integer from public.notifications where kind = 'birthday'
  and birthday_membership_id = 'ae000000-0000-4000-8000-000000000009'), 0, '« personne » : aucun rappel au responsable');
update public.persons set birthday_visibility = 'leaders' where email = 'fidele@test.local';
select public.generate_birthday_reminders((select midi from lot26_midi));
select ok((select count(*)::integer from public.notifications where kind = 'birthday'
  and birthday_membership_id = 'ae000000-0000-4000-8000-000000000009') >= 1
  or extract(day from now() at time zone 'America/Toronto') > 28, '« mes responsables » : le rappel part');

-- ---------------------------------------------------------------------------
-- 5. Télécharger mes données (V06-26)
-- ---------------------------------------------------------------------------
insert into public.pastoral_notes (community_id, church_id, membership_id, author_person_id, body)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'ae000012-0000-4000-8000-000000000001',
        'ad000012-0000-4000-8000-000000000001', 'Note pastorale fictive : NE DOIT PAS SORTIR');
select tests.lot26_login('moi-fidele@test.local');
select is(public.my_data_export('0a000000-0000-4000-8000-000000000001') #>> '{person,email}', 'moi-fidele@test.local',
  'mes données : ma fiche');
select is(jsonb_array_length(public.my_data_export('0a000000-0000-4000-8000-000000000001') -> 'memberships'), 1,
  '... mes églises');
select is(public.my_data_export('0a000000-0000-4000-8000-000000000001') #>> '{saved_items,0,kind}', 'service', '... mes enregistrés');
select ok(position('NE DOIT PAS SORTIR' in public.my_data_export('0a000000-0000-4000-8000-000000000001')::text) = 0,
  'jamais les notes pastorales');
select ok(position('serie-fidele@' in public.my_data_export('0a000000-0000-4000-8000-000000000001')::text) = 0
  and position('p256dh' in public.my_data_export('0a000000-0000-4000-8000-000000000001')::text) = 0,
  'ni les données d''une autre personne, ni les clés d''un appareil');
select tests.clear_authentication();
select tests.authenticate_as('moi-fidele@test.local', 'aal1');
select is(public.my_data_export('0a000000-0000-4000-8000-000000000001'), null, 'sans session active : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 6. Supprimer mon compte (V06-26) : la procédure de V05-11
-- ---------------------------------------------------------------------------
select tests.lot26_login('fidele@test.local');
select results_eq($$ select has_role, has_children from public.my_account_deletion_blockers('0a000000-0000-4000-8000-000000000001') $$,
  $$ values (false, true) $$, 'ce qui bloque : des enfants à charge');
select throws_ok($$ select public.delete_my_account('0a000000-0000-4000-8000-000000000001', 'Fidèle Test') $$,
  '23503', null, 'responsable d''un foyer avec des enfants : refusé');
select tests.clear_authentication();
select tests.lot26_login('pasteur@test.local');
select throws_ok($$ select public.delete_my_account('0a000000-0000-4000-8000-000000000001',
  (select first_name || ' ' || last_name from public.persons where email = 'pasteur@test.local')) $$,
  '23503', null, 'une personne qui a un rôle : refusée');
select tests.clear_authentication();

select tests.lot26_login('suppression-fidele@test.local');
select throws_ok($$ select public.delete_my_account('0a000000-0000-4000-8000-000000000001', 'Quelqu''un Autre') $$,
  '23514', null, 'la confirmation doit être son nom complet');
select lives_ok($$ select public.delete_my_account('0a000000-0000-4000-8000-000000000001', '  partante   TEST ') $$,
  'son nom complet (casse et espaces libres) : supprimé');
select tests.clear_authentication();
select results_eq($$ select first_name, email, user_id, anonymized_at is not null from public.persons
  where id = 'ad000012-0000-4000-8000-000000000002' $$,
  $$ values ('Personne', null::text, null::uuid, true) $$, 'la fiche est anonyme, sans compte');
select is((select count(*)::integer from auth.users where id = 'ab000012-0000-4000-8000-000000000002'), 0,
  'le compte de connexion est supprimé');
select is((select status::text from public.memberships where id = 'ae000012-0000-4000-8000-000000000002'), 'left',
  'son appartenance est archivée (« Parti »)');

select * from finish();
rollback;
