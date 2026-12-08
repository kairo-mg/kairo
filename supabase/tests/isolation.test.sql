-- V02-05 · Tests d'isolation : « le test le plus important du projet » (fiche 0.2.0).
-- Sur les VRAIES données de test (seed.sql) : une église ne voit jamais l'autre, chaque rôle ne voit que son périmètre
-- (matrice de SECURITE-RLS.md, ligne « Fiches »), et personne n'écrit chez l'autre.
-- Les aides tests.authenticate_as et tests.clear_authentication viennent de _helpers.sql (exécuté en premier).
--
-- Données (seed.sql) : Saint-Hyacinthe (communauté Vases d'honneur) a 9 personnes, dont 7 avec un rôle ; l'Église
-- test (autre communauté) a 2 personnes, dont 1 avec un rôle. La ligne « responsable de tribu » arrive en 0.3.0.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
-- Les COMPTES portent sur les données de test (identifiants fixes ad…, ae…, af… de seed.sql) : les tests de parcours
-- créent de vrais comptes dans la base locale (activations, V02-10), et ce fichier doit rester juste après eux.
-- Les vérifications « ne voit rien de l'autre église » portent, elles, sur TOUTES les lignes.
begin;
select plan(42);

-- Garde-fou : les données de test sont bien là (sinon tout « ne voit rien » passerait à vide)
select is((select count(*)::int from public.memberships where church_id = '0c000000-0000-4000-8000-000000000001' and id::text like 'ae000000-%'), 9, 'données : 9 appartenances à Saint-Hyacinthe');
select is((select count(*)::int from public.memberships where church_id = '0c000000-0000-4000-8000-000000000002' and id::text like 'ae000000-%'), 2, 'données : 2 appartenances à l''Église test');
select is((select count(*)::int from public.member_roles where id::text like 'af000000-%'), 8, 'données : 8 rôles');

-- ---------------------------------------------------------------------------
-- Non connecté : rien
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.persons $$, '42501', null, 'non connecté (anon) : aucun droit sur les fiches');
select throws_ok($$ select * from public.memberships $$, '42501', null, 'non connecté (anon) : aucun droit sur les appartenances');
select throws_ok($$ select * from public.member_roles $$, '42501', null, 'non connecté (anon) : aucun droit sur les rôles');
reset role;

-- ---------------------------------------------------------------------------
-- Fidèle de Saint-Hyacinthe : sa propre fiche, rien d'autre
-- ---------------------------------------------------------------------------
select tests.authenticate_as('fidele@test.local');
select results_eq($$ select coalesce(email, first_name) from public.persons order by email nulls last $$, array['fidele@test.local', 'Enfant'], 'fidèle : sa propre fiche seulement et celle de son enfant (V03-05)');
select results_eq($$ select person_id from public.memberships order by person_id $$, array['ad000000-0000-4000-8000-000000000009'::uuid, 'ad000002-0000-4000-8000-000000000001'::uuid], 'fidèle : sa propre appartenance seulement et celle de son enfant (V03-05)');
select is_empty($$ select 1 from public.member_roles $$, 'fidèle : aucun rôle visible');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Pasteur principal de Saint-Hyacinthe : toutes les fiches de son église, aucune de l'Église test
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local');
select is((select count(*)::int from public.persons where id::text like 'ad000000-%'), 9, 'pasteur : les 9 fiches de Saint-Hyacinthe');
select is_empty($$ select 1 from public.persons where community_id = '0a000000-0000-4000-8000-000000000002' $$, 'pasteur : aucune fiche de l''Église test');
select is_empty($$ select 1 from public.memberships where church_id = '0c000000-0000-4000-8000-000000000002' $$, 'pasteur : aucune appartenance de l''Église test');
select is((select count(*)::int from public.member_roles where id::text like 'af000000-%'), 7, 'pasteur : les 7 rôles de son église');
select is_empty($$ select 1 from public.member_roles where church_id = '0c000000-0000-4000-8000-000000000002' $$, 'pasteur : aucun rôle de l''Église test');
select tests.clear_authentication();

-- Le pasteur adjoint voit les fiches (rôle pastor), comme le principal
select tests.authenticate_as('adjoint@test.local');
select is((select count(*)::int from public.persons where id::text like 'ad000000-%'), 9, 'pasteur adjoint : les 9 fiches de Saint-Hyacinthe');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Super admin de Saint-Hyacinthe et accueil : les fiches de leur église ; l'accueil ne voit pas les rôles des autres
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin@test.local');
select is((select count(*)::int from public.persons where id::text like 'ad000000-%'), 9, 'super admin : les 9 fiches de Saint-Hyacinthe');
select is((select count(*)::int from public.member_roles where id::text like 'af000000-%'), 7, 'super admin : les 7 rôles de son église');
select is_empty($$ select 1 from public.persons where community_id = '0a000000-0000-4000-8000-000000000002' $$, 'super admin : aucune fiche de l''Église test');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select is((select count(*)::int from public.persons where id::text like 'ad000000-%'), 1, 'accueil : sa propre fiche complète seulement');
select results_eq($$ select role::text from public.member_roles $$, array['welcome'], 'accueil : son propre rôle seulement');
select is_empty($$ select 1 from public.persons where community_id = '0a000000-0000-4000-8000-000000000002' $$, 'accueil : aucune fiche de l''Église test');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Trésorier, responsable de département, média : leur fiche seulement (la matrice ne leur ouvre pas les fiches)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('tresorier@test.local');
select results_eq($$ select email from public.persons $$, array['tresorier@test.local'], 'trésorier : sa fiche seulement');
select results_eq($$ select role::text from public.member_roles $$, array['treasurer'], 'trésorier : son rôle seulement');
select tests.clear_authentication();

select tests.authenticate_as('departement@test.local');
select results_eq($$ select email from public.persons $$, array['departement@test.local'], 'responsable de département : sa fiche seulement');
select tests.clear_authentication();

select tests.authenticate_as('media@test.local');
select results_eq($$ select email from public.persons $$, array['media@test.local'], 'média : sa fiche seulement');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Super admin de l'Église test : son église, rien de Saint-Hyacinthe
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin-test@test.local');
select is((select count(*)::int from public.persons where id::text like 'ad000000-%'), 2, 'super admin de l''Église test : les 2 fiches de son église');
select is_empty($$ select 1 from public.persons where community_id = '0a000000-0000-4000-8000-000000000001' $$, 'super admin de l''Église test : aucune fiche de Saint-Hyacinthe');
select is_empty($$ select 1 from public.memberships where church_id = '0c000000-0000-4000-8000-000000000001' $$, 'super admin de l''Église test : aucune appartenance de Saint-Hyacinthe');
select is((select count(*)::int from public.member_roles where id::text like 'af000000-%'), 1, 'super admin de l''Église test : le seul rôle de son église');
select tests.clear_authentication();

select tests.authenticate_as('fidele-test@test.local');
select results_eq($$ select email from public.persons $$, array['fidele-test@test.local'], 'fidèle de l''Église test : sa fiche seulement');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Personne n'écrit chez l'autre (ni chez soi, en attendant V02-09, V02-10, V02-14 et 0.3.0) — même avec aal2
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin-test@test.local', 'aal2');
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae00000a-0000-4000-8000-00000000000a', 'super_admin') $$,
  '42501', null, 'super admin de l''Église test : ne peut pas se donner un rôle à Saint-Hyacinthe'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status)
     values ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-00000000000a', 'member') $$,
  '42501', null, 'super admin de l''Église test : ne peut pas s''inscrire à Saint-Hyacinthe'
);
select throws_ok($$ update public.persons set first_name = 'X' where email = 'pasteur@test.local' $$,
  '42501', null, 'super admin de l''Église test : ne peut pas modifier une fiche de Saint-Hyacinthe');
select throws_ok($$ delete from public.memberships where church_id = '0c000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'super admin de l''Église test : ne peut pas effacer des appartenances de Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local', 'aal2');
select throws_ok($$ update public.member_roles set archived_at = now() where church_id = '0c000000-0000-4000-8000-000000000002' $$,
  '42501', null, 'pasteur de Saint-Hyacinthe : ne peut pas retirer un rôle de l''Église test');
select throws_ok($$ update public.persons set last_name = 'X' where email = 'fidele@test.local' $$,
  '42501', null, 'pasteur : ne modifie pas une fiche par l''API (0.3.0)');
select throws_ok($$ truncate public.persons cascade $$, '42501', null, 'pasteur : ne peut pas vider les fiches (TRUNCATE)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Rien n'a bougé (garde-fou)
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.member_roles where id::text like 'af000000-%'), 8, 'aucun rôle ajouté ni retiré');
select is((select count(*)::int from public.memberships where archived_at is null and id::text like 'ae000000-%'), 11, 'aucune appartenance ajoutée, archivée ni effacée');
select is((select first_name from public.persons where email = 'pasteur@test.local'), 'Pasteur', 'aucune fiche modifiée');

-- Les aides elles-mêmes : un compte inconnu est une erreur, pas un test qui passe à vide
select throws_ok($$ select tests.authenticate_as('inconnu@test.local') $$, 'P0001', null, 'authenticate_as refuse un compte inexistant');
select is(current_user::text, 'postgres', 'clear_authentication remet le propriétaire de la base');

select * from finish();
rollback;
