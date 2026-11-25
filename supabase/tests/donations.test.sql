-- Lot 28 · Les dons (V07-01, V07-02, V07-03, décision 21) : qui voit quoi (tableau de la fiche 0.7.0), écriture par le
-- trésorier seulement, cents et devise, journal complet lu par le trésorier seul, module Dons ; tables 2027 fermées
-- (V07-15). Personnes fictives ; tout est annulé à la fin. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(56);

create temporary table lot28_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot28_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot28_sessions;
create function tests.lot28_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot28_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table lot28_ids (cle text primary key, id uuid);
grant select, insert on lot28_ids to authenticated;
-- Saint-Hyacinthe (0c…01) : Dîme (d0c…01), Offrande (d0c…02), Comptant (d0d…01), Chèque (d0d…02) ; fidele@ (ad…09)
create temporary table lot28_c as select
  '0c000000-0000-4000-8000-000000000001'::uuid as eglise,
  'd0c00000-0000-4000-8000-000000000001'::uuid as dime,
  'd0c00000-0000-4000-8000-000000000002'::uuid as offrande,
  'd0d00000-0000-4000-8000-000000000001'::uuid as comptant,
  'ad000000-0000-4000-8000-000000000009'::uuid as donateur;
grant select on lot28_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Les tables
-- ---------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.donations'::regclass,
  'public.donation_categories'::regclass, 'public.payment_methods'::regclass)), 'RLS : dons, catégories, modes');
select ok(not has_table_privilege('authenticated', 'public.donations', 'insert')
  and not has_table_privilege('authenticated', 'public.donations', 'update')
  and not has_table_privilege('authenticated', 'public.donations', 'delete'), 'aucune écriture directe des dons');
select col_type_is('public', 'donations', 'amount_cents', 'integer', 'les montants sont des cents entiers');

-- ---------------------------------------------------------------------------
-- 2. Catégories et modes (V07-01)
-- ---------------------------------------------------------------------------
select tests.lot28_login('tresorier@test.local');
select results_eq($$ select name from public.donation_categories where church_id = (select eglise from lot28_c)
  and archived_at is null order by position $$,
  $$ values ('Dîme'), ('Offrande'), ('Missions'), ('Construction') $$, 'les catégories de l''église pilote');
select lives_ok($$ insert into lot28_ids select 'jeunesse', public.save_donation_option((select eglise from lot28_c),
  'category', 'Jeunesse', 5) $$, 'le trésorier ajoute une catégorie');
select throws_ok($$ select public.save_donation_option((select eglise from lot28_c), 'category', ' dîme ') $$,
  '23505', null, 'une catégorie en double (casse et espaces) : refusée');
select lives_ok($$ select public.save_donation_option((select eglise from lot28_c), 'category', 'Jeunes', 5,
  (select id from lot28_ids where cle = 'jeunesse')) $$, 'la renommer');
select lives_ok($$ select public.archive_donation_option((select eglise from lot28_c), 'category',
  (select id from lot28_ids where cle = 'jeunesse')) $$, 'la retirer');
select is((select count(*)::integer from public.donation_categories where name = 'Jeunes' and archived_at is not null), 1,
  'retirée, pas effacée');
select lives_ok($$ insert into lot28_ids select 'interac', public.save_donation_option((select eglise from lot28_c),
  'method', 'Virement bancaire') $$, 'ajouter un mode de paiement');
select throws_ok($$ select public.save_donation_option((select eglise from lot28_c), 'note', 'X') $$,
  '23514', null, 'un type inconnu : refusé');
select tests.clear_authentication();

select tests.lot28_login('fidele@test.local', 'aal1');
select is((select count(*)::integer from public.donation_categories), 0, 'un fidèle ne lit pas les catégories');
select throws_ok($$ select public.save_donation_option((select eglise from lot28_c), 'category', 'Pirate') $$,
  '42501', null, 'ni n''en crée');
select tests.clear_authentication();
select tests.lot28_login('accueil@test.local');
select throws_ok($$ select public.save_donation_option((select eglise from lot28_c), 'category', 'Pirate') $$,
  '42501', null, 'l''accueil non plus');
select tests.clear_authentication();
select tests.lot28_login('superadmin-test@test.local');
select is((select count(*)::integer from public.donation_categories), 0, 'une autre communauté ne lit rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Saisir (V07-02) : le trésorier seulement, cents, devise de l'église, vérifications
-- ---------------------------------------------------------------------------
select tests.lot28_login('tresorier@test.local');
select lives_ok($$ insert into lot28_ids select 'quete', public.record_donation((select eglise from lot28_c),
  (select offrande from lot28_c), (select comptant from lot28_c), 123456, current_date - 1) $$,
  'une quête : 1 234,56 $');
select lives_ok($$ insert into lot28_ids select 'nominatif', public.record_donation((select eglise from lot28_c),
  (select dime from lot28_c), (select comptant from lot28_c), 5000, current_date - 1, null, (select donateur from lot28_c)) $$,
  'un don nominatif : 50,00 $');
select results_eq($$ select amount_cents, currency, person_id from public.donations order by amount_cents $$,
  $$ values (5000, 'CAD', 'ad000000-0000-4000-8000-000000000009'::uuid), (123456, 'CAD', null::uuid) $$,
  'le trésorier lit les deux, en cents et dans la devise de l''église');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 0, current_date) $$, '23514', null, 'un montant nul : refusé');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 100000001, current_date) $$, '23514', null, 'plus de 1 000 000 $ : refusé');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 1000, current_date + 2) $$, '23514', null, 'une date dans le futur : refusée');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select id from lot28_ids where cle = 'jeunesse'),
  (select comptant from lot28_c), 1000, current_date) $$, '23514', null, 'une catégorie retirée : refusée');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 1000, current_date, null, 'ad000010-0000-4000-8000-000000000001') $$,
  '23514', null, 'un donateur d''une autre église : refusé');
select throws_ok($$ insert into public.donations (community_id, church_id, category_id, payment_method_id, amount_cents,
  currency, donated_on, recorded_by) values ('0a000000-0000-4000-8000-000000000001', (select eglise from lot28_c),
  (select dime from lot28_c), (select comptant from lot28_c), 100, 'CAD', current_date,
  'ad000000-0000-4000-8000-000000000005') $$, '42501', null, 'aucune insertion directe');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Lire (V07-03) : le tableau de la fiche
-- ---------------------------------------------------------------------------
select tests.lot28_login('pasteur@test.local');
select results_eq($$ select amount_cents from public.donations $$, $$ values (123456) $$,
  'le pasteur lit la quête, pas le don nominatif');
select results_eq($$ select total_cents, offerings_cents, named_cents from public.donation_totals((select eglise from lot28_c),
  current_date - 30, current_date) order by total_cents $$, $$ values (5000::bigint, 0::bigint, 5000::bigint),
  (123456::bigint, 123456::bigint, 0::bigint) $$, '... mais voit les totaux par catégorie, sans aucun nom');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 1000, current_date) $$, '42501', null, 'le pasteur ne saisit pas');
select is((select count(*)::integer from public.audit_log where table_name = 'donations'), 0,
  'ni ne lit le journal des dons (il contient le donateur)');
select tests.clear_authentication();

select tests.lot28_login('superadmin@test.local');
select results_eq($$ select amount_cents from public.donations $$, $$ values (123456) $$,
  'le super admin lit la quête, pas le don nominatif');
select is((select count(*)::integer from public.donation_totals((select eglise from lot28_c), current_date - 30, current_date)), 2,
  '... et les totaux');
select is((select count(*)::integer from public.audit_log where table_name = 'donations'), 0,
  'le journal des dons lui est fermé');
select ok((select count(*)::integer from public.audit_log where table_name = 'donation_categories') > 0,
  'le journal des catégories lui reste ouvert');
select tests.clear_authentication();

select tests.lot28_login('tresorier@test.local', 'aal1');
select is((select count(*)::integer from public.donations), 0, 'le trésorier sans double authentification : rien');
select tests.clear_authentication();
select tests.authenticate_as('tresorier@test.local', 'aal2');
select is((select count(*)::integer from public.donations), 0, 'sans session active : rien');
select tests.clear_authentication();

select tests.lot28_login('accueil@test.local');
select is((select count(*)::integer from public.donations) + (select count(*)::integer
  from public.donation_totals((select eglise from lot28_c), current_date - 30, current_date)), 0,
  'l''accueil : ni dons, ni totaux');
select tests.clear_authentication();
select tests.lot28_login('departement@test.local');
select is((select count(*)::integer from public.donations), 0, 'un responsable de département : rien');
select tests.clear_authentication();
select tests.lot28_login('fidele@test.local', 'aal1');
select is((select count(*)::integer from public.donations), 0, 'le donateur lui-même ne lit pas le registre');
select tests.clear_authentication();
select tests.lot28_login('superadmin-test@test.local');
select is((select count(*)::integer from public.donations) + (select count(*)::integer
  from public.donation_totals((select eglise from lot28_c), current_date - 30, current_date)), 0,
  'une autre communauté : rien');
select tests.clear_authentication();

-- La délégation du pasteur principal (V05-16) ouvre les dons nominatifs à l'adjoint, en lecture seulement
select tests.lot28_login('pasteur@test.local');
select lives_ok($$ insert into lot28_ids select 'delegation', public.grant_sensitive_access((select eglise from lot28_c),
  'ae000000-0000-4000-8000-000000000003', 'named_donations', 'Vérification des reçus (fictif)') $$,
  'le pasteur principal délègue les dons nominatifs à l''adjoint');
select tests.clear_authentication();
select tests.lot28_login('adjoint@test.local');
select is((select count(*)::integer from public.donations), 2, 'l''adjoint délégué lit aussi le don nominatif');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 1000, current_date) $$, '42501', null, '... sans pouvoir saisir');
select tests.clear_authentication();
select tests.lot28_login('pasteur@test.local');
select lives_ok($$ select public.revoke_sensitive_access((select id from lot28_ids where cle = 'delegation')) $$, 'retrait');
select tests.clear_authentication();
select tests.lot28_login('adjoint@test.local');
select is((select count(*)::integer from public.donations), 1, 'délégation retirée : le nominatif se referme');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 5. Corriger, retirer : le journal garde l'avant et l'après
-- ---------------------------------------------------------------------------
select tests.lot28_login('tresorier@test.local');
select lives_ok($$ select public.update_donation((select id from lot28_ids where cle = 'nominatif'), (select dime from lot28_c),
  (select comptant from lot28_c), 7500, current_date - 1, null, (select donateur from lot28_c)) $$, 'corriger : 75,00 $');
select results_eq($$ select (before ->> 'amount_cents')::integer, (after ->> 'amount_cents')::integer from public.audit_log
  where table_name = 'donations' and row_id = (select id from lot28_ids where cle = 'nominatif') and action = 'update' $$,
  $$ values (5000, 7500) $$, 'le trésorier lit l''avant et l''après dans le journal');
select lives_ok($$ select public.archive_donation((select id from lot28_ids where cle = 'quete')) $$, 'retirer la quête');
select is((select count(*)::integer from public.donations), 1, 'retirée du registre');
select tests.clear_authentication();
select is((select count(*)::integer from public.donations where id = (select id from lot28_ids where cle = 'quete')
  and archived_at is not null), 1, '... archivée, jamais effacée');

select tests.lot28_login('pasteur@test.local');
select throws_ok($$ select public.archive_donation((select id from lot28_ids where cle = 'nominatif')) $$,
  '42501', null, 'le pasteur ne retire pas un don');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 6. Module Dons inactif : rien (règle 11)
-- ---------------------------------------------------------------------------
update kairo.community_modules set enabled = false where community_id = '0a000000-0000-4000-8000-000000000001'
  and module_key = 'donations';
select tests.lot28_login('tresorier@test.local');
select is((select count(*)::integer from public.donations) + (select count(*)::integer from public.donation_categories), 0,
  'module inactif : ni dons, ni catégories');
select throws_ok($$ select public.record_donation((select eglise from lot28_c), (select dime from lot28_c),
  (select comptant from lot28_c), 1000, current_date) $$, '42501', null, 'module inactif : pas de saisie');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 7. Les tables de 2027 (V07-15) : vides, fermées
-- ---------------------------------------------------------------------------
select ok((select bool_and(relrowsecurity) from pg_class where oid in ('public.inventory_items'::regclass,
  'public.inventory_movements'::regclass, 'public.transfers'::regclass, 'public.monthly_reports'::regclass)),
  'tables 2027 : RLS activée');
select ok(not has_table_privilege('authenticated', 'public.inventory_items', 'select')
  and not has_table_privilege('authenticated', 'public.inventory_movements', 'select')
  and not has_table_privilege('authenticated', 'public.transfers', 'select')
  and not has_table_privilege('authenticated', 'public.monthly_reports', 'select')
  and not has_table_privilege('anon', 'public.transfers', 'select'), 'tables 2027 : aucun droit');
select is((select count(*)::integer from pg_policies where tablename in ('inventory_items', 'inventory_movements',
  'transfers', 'monthly_reports')), 0, 'tables 2027 : aucune politique');
select is((select (select count(*) from public.inventory_items) + (select count(*) from public.inventory_movements)
  + (select count(*) from public.transfers) + (select count(*) from public.monthly_reports))::integer, 0, 'tables 2027 : vides');
select throws_ok($$ insert into public.monthly_reports (community_id, church_id, month)
  values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', date '2027-01-15') $$,
  '23514', null, 'un rapport mensuel : le 1er du mois');

select * from finish();
rollback;
