-- Lot 33 · V08-02 · « Donner mon avis » : qui envoie, qui lit, qui trie. Tout est annulé.
-- Comptes (seed.sql) : fidele@ et accueil@ (Saint-Hyacinthe, 0c…01), superadmin@ (super admin de Saint-Hyacinthe),
-- superadmin-test@ (super admin de l'Église test, autre communauté). Comment lancer : pnpm db:reset puis pnpm test:db.
-- Les comptes ne portent que sur les retours de CE test (created_at = now(), l'heure de la transaction) : les retours
-- laissés par les tests de parcours ne changent rien.
begin;
select plan(24);

create temporary table fb_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on fb_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from fb_sessions;
create function tests.fb_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.fb_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table fb_ids (nom text primary key, id uuid);
grant select, insert on fb_ids to authenticated;

-- Envoyer
select tests.fb_login('fidele@test.local');
insert into fb_ids select 'fidele', public.submit_feedback('0c000000-0000-4000-8000-000000000001', '/agenda',
  'Le bouton « Enregistrer » est difficile à trouver (retour fictif).');
select isnt((select id from fb_ids where nom = 'fidele'), null, 'un fidèle envoie un retour à son église');
select is((select count(*)::integer from public.feedback where created_at = now()), 1, 'le fidèle lit son propre retour');
select is((select person_id from public.feedback where created_at = now()), 'ad000000-0000-4000-8000-000000000009'::uuid,
  'l''auteur est la personne connectée, jamais un paramètre');
select throws_ok($$ select public.submit_feedback('0c000000-0000-4000-8000-000000000003', '/', 'Fictif') $$,
  '42501', null, 'refusé : une église où la personne n''a pas d''appartenance');
select throws_ok($$ select public.submit_feedback('0c000000-0000-4000-8000-000000000001', '/', '   ') $$,
  '23514', null, 'refusé : un message vide');
select throws_ok($$ select public.submit_feedback('0c000000-0000-4000-8000-000000000001', '/', repeat('a', 2001)) $$,
  '23514', null, 'refusé : un message de plus de 2 000 caractères');
select throws_ok($$ select public.submit_feedback('0c000000-0000-4000-8000-000000000001', 'https://ailleurs.test', 'Fictif') $$,
  '23514', null, 'refusé : une page qui n''est pas un chemin de l''application');
select throws_ok($$ insert into public.feedback (community_id, church_id, person_id, page, message)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
          'ad000000-0000-4000-8000-000000000009', '/', 'Direct') $$,
  '42501', null, 'refusé : écrire directement dans la table');
select throws_ok(format($$ select public.triage_feedback(%L, 'blocking') $$, (select id from fb_ids where nom = 'fidele')),
  '42501', null, 'refusé : le fidèle ne trie pas, même son retour');

-- Un responsable (accueil) envoie aussi, mais ne lit pas les retours des autres
select tests.fb_login('accueil@test.local');
select lives_ok($$ select public.submit_feedback('0c000000-0000-4000-8000-000000000001', '/admin/pointage', 'Retour fictif de l''accueil') $$,
  'un responsable envoie un retour');
select is((select count(*)::integer from public.feedback where created_at = now()), 1, 'l''accueil ne lit que le sien');
select throws_ok(format($$ select public.triage_feedback(%L, 'important') $$, (select id from fb_ids where nom = 'fidele')),
  '42501', null, 'refusé : l''accueil ne trie pas');

-- Le super admin de l'église lit et trie
select tests.fb_login('superadmin@test.local', 'aal1');
select is((select count(*)::integer from public.feedback where created_at = now()), 0, 'super admin sans double authentification : rien');
select tests.fb_login('superadmin@test.local');
select is((select count(*)::integer from public.feedback where created_at = now()), 2, 'le super admin lit les retours de son église');
select ok(public.triage_feedback((select id from fb_ids where nom = 'fidele'), 'important'), 'le super admin trie');
select results_eq(format($$ select severity, status, triaged_by from public.feedback where id = %L $$,
    (select id from fb_ids where nom = 'fidele')),
  $$ values ('important'::text, 'triaged'::text, 'ad000000-0000-4000-8000-000000000004'::uuid) $$,
  'le niveau, l''état « trié » et qui a trié');
select ok(public.triage_feedback((select id from fb_ids where nom = 'fidele'), 'important', true),
  'le super admin marque le retour « fait »');
select is((select status from public.feedback where id = (select id from fb_ids where nom = 'fidele')), 'done',
  'l''état « fait » est enregistré');
select throws_ok(format($$ select public.triage_feedback(%L, 'urgent') $$, (select id from fb_ids where nom = 'fidele')),
  '23514', null, 'refusé : un niveau inconnu');
select throws_ok(format($$ update public.feedback set severity = 'later' where id = %L $$, (select id from fb_ids where nom = 'fidele')),
  '42501', null, 'refusé : modifier directement, même pour le super admin');

-- Le super admin d'une autre communauté ne voit ni ne trie
select tests.fb_login('superadmin-test@test.local');
select is((select count(*)::integer from public.feedback where created_at = now()), 0, 'autre communauté : aucun retour lu');
select throws_ok(format($$ select public.triage_feedback(%L, 'later') $$, (select id from fb_ids where nom = 'fidele')),
  '42501', null, 'refusé : trier le retour d''une autre communauté');

-- Au plus 20 retours par personne sur 24 heures ; le journal d'audit est masqué
select tests.fb_login('fidele@test.local');
select throws_ok($$ select public.submit_feedback('0c000000-0000-4000-8000-000000000001', '/', 'Retour fictif ' || g)
  from generate_series(1, 20) g $$, '54000', null, 'refusé : le 21e retour en 24 heures');
select tests.clear_authentication();
select ok((select bool_and(masked and after::text not like '%Enregistrer%') from public.audit_log
  where table_name = 'feedback'), 'le journal d''audit est masqué : aucun message en clair');

select * from finish();
rollback;
