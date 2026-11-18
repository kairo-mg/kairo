-- V02-08 · admin_church_ids : qui peut entrer dans l'administration, et de quelle église.
-- Sur les données de test (seed.sql) et les aides de _helpers.sql. Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(14);

select is(
  (select p.prosecdef and p.provolatile = 's' and p.proconfig = array['search_path=""']
   from pg_proc p where p.oid = 'public.admin_church_ids(uuid)'::regprocedure),
  true,
  'SECURITY DEFINER, STABLE, search_path vide'
);
select is(has_function_privilege('anon', 'public.admin_church_ids(uuid)', 'execute'), false, 'anon ne peut pas l''appeler');

-- Chaque rôle d'administration de Saint-Hyacinthe entre ; le fidèle, non
select tests.authenticate_as('pasteur@test.local');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$,
  array['0c000000-0000-4000-8000-000000000001'::uuid], 'pasteur : Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('superadmin@test.local');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$,
  array['0c000000-0000-4000-8000-000000000001'::uuid], 'super admin : Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('tresorier@test.local');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$,
  array['0c000000-0000-4000-8000-000000000001'::uuid], 'trésorier : Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$,
  array['0c000000-0000-4000-8000-000000000001'::uuid], 'accueil : Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('departement@test.local');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$,
  array['0c000000-0000-4000-8000-000000000001'::uuid], 'responsable de département (rôle sur un périmètre) : Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('fidele@test.local');
select is_empty($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$, 'fidèle sans rôle : aucune église');
select tests.clear_authentication();

select tests.authenticate_as('connexion@test.local');
select is_empty($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$, 'autre fidèle sans rôle : aucune église');
select tests.clear_authentication();

-- Autre communauté
select tests.authenticate_as('superadmin-test@test.local');
select is_empty($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$, 'super admin de l''Église test : rien à Vases d''honneur');
select results_eq($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000002') $$,
  array['0c000000-0000-4000-8000-000000000002'::uuid], 'super admin de l''Église test : son église');
select tests.clear_authentication();

-- Le rôle « member » n'ouvre pas l'administration ; un rôle archivé non plus
insert into public.member_roles (community_id, church_id, membership_id, role)
values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009', 'member');
select tests.authenticate_as('fidele@test.local');
select is_empty($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$, 'le rôle « member » n''ouvre pas l''administration');
select tests.clear_authentication();

update public.member_roles set archived_at = now() where id = 'af000000-0000-4000-8000-000000000005';
select tests.authenticate_as('tresorier@test.local');
select is_empty($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$, 'rôle archivé : plus d''accès');
select tests.clear_authentication();

-- Non connecté
set local role authenticated;
select set_config('request.jwt.claims', '', true);
select is_empty($$ select public.admin_church_ids('0a000000-0000-4000-8000-000000000001') $$, 'sans session : aucune église');
reset role;

select * from finish();
rollback;
