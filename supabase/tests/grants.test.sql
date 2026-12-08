-- Droits EXPLICITES sur les tables (migration explicit_table_grants). Un projet Supabase hébergé ne donne plus de
-- privilèges par défaut sur les nouvelles tables : ce qui marche en local doit donc venir d'un GRANT écrit.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(17);

-- 1. authenticated LIT les tables qui ont des politiques de lecture (la RLS filtre les lignes)
select ok(has_table_privilege('authenticated', 'public.persons', 'select'), 'authenticated lit persons (RLS ensuite)');
select ok(has_table_privilege('authenticated', 'public.memberships', 'select'), 'authenticated lit memberships');
select ok(has_table_privilege('authenticated', 'public.member_roles', 'select'), 'authenticated lit member_roles');
select ok(has_table_privilege('authenticated', 'public.invitations', 'select'), 'authenticated lit invitations');
select ok(has_table_privilege('authenticated', 'public.audit_log', 'select'), 'authenticated lit audit_log');

-- … sans jamais y écrire directement (les fonctions le font)
select ok(not has_table_privilege('authenticated', 'public.persons', 'insert,update,delete'), 'authenticated n''écrit pas persons');
select ok(not has_table_privilege('authenticated', 'public.member_roles', 'insert,update,delete'), 'authenticated n''écrit pas member_roles');
select ok(not has_table_privilege('authenticated', 'public.invitations', 'insert,update,delete'), 'authenticated n''écrit pas invitations');

-- 2. anon ne lit rien ; les tables sans politique sont fermées
select ok(not has_table_privilege('anon', 'public.persons', 'select'), 'anon ne lit pas persons');
select ok(not has_table_privilege('anon', 'public.invitations', 'select'), 'anon ne lit pas invitations');
select ok(not has_table_privilege('authenticated', 'public.church_settings', 'insert,update,delete'), 'church_settings : aucune écriture directe (V03-14 : lecture par la RLS, écriture par update_church_settings)');
select ok(not has_table_privilege('authenticated', 'public.territories', 'select,insert,update,delete'), 'territories fermée à authenticated');
select ok(not has_table_privilege('authenticated', 'public.login_attempts', 'select'), 'login_attempts fermée à authenticated');

-- 3. Une NOUVELLE table de public n'a aucun droit pour anon ni authenticated sans GRANT écrit : en local comme en
--    préproduction (c'est ce qui manquait pour voir le problème avant la préproduction)
create table public.table_sans_grant (id uuid primary key);
select ok(not has_table_privilege('authenticated', 'public.table_sans_grant', 'select'), 'nouvelle table : rien pour authenticated');
select ok(not has_table_privilege('anon', 'public.table_sans_grant', 'select'), 'nouvelle table : rien pour anon');

-- 4. Le parcours qui cassait en préproduction : une personne connectée lit SA fiche
select tests.authenticate_as('accueil@test.local', 'aal1');
select results_eq($$ select email from public.persons $$, array['accueil@test.local'], 'connecté : sa fiche se lit (GRANT puis RLS)');
select tests.clear_authentication();
select tests.authenticate_as('superadmin@test.local');
select ok((select count(*) from public.persons where id::text like 'ad000000-%') > 1, 'super admin aal2 : les fiches de son église se lisent');
select tests.clear_authentication();

select * from finish();
rollback;
