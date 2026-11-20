-- V02-02 · Personnes, appartenances, rôles : les garde-fous de la base (contraintes, clés étrangères, index uniques).
-- Les politiques RLS (qui voit quoi) arrivent avec V02-04 et leurs tests d'isolation avec V02-05 ; ici, on vérifie
-- que les tables sont FERMÉES en attendant.
-- Comment lancer : pnpm test:db (Supabase doit tourner : pnpm supabase start).
-- Les données de test sont créées ici et annulées à la fin (rollback) : le test ne dépend pas de seed.sql.
--
-- Codes d'erreur : 23505 = doublon interdit ; 23503 = clé étrangère ; 23514 = règle (check) ; 22P02 = valeur
-- d'énumération inconnue ; 42501 = droit refusé.
begin;
select plan(39);

-- ---------------------------------------------------------------------------
-- Préparation : deux communautés (A et B), deux églises dans A, une dans B, deux comptes
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name, cell_id)
select v.id::uuid, v.slug, v.name, c.id
from (values
  ('00000000-0000-0000-0000-0000000000a1', 'tests-a', 'Communauté A'),
  ('00000000-0000-0000-0000-0000000000b1', 'tests-b', 'Communauté B')
) as v (id, slug, name)
cross join kairo.cells c where c.region = 'ca-central';

insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
select v.id::uuid, v.community_id::uuid, c.id, v.slug, v.name, 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
from (values
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'a-une', 'Église A1'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000a1', 'a-deux', 'Église A2'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b1', 'b-une', 'Église B1')
) as v (id, community_id, slug, name)
cross join kairo.cells c where c.region = 'ca-central';

insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000f1', 'authenticated', 'authenticated', 'un@test.local'),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-0000000000f2', 'authenticated', 'authenticated', 'deux@test.local');

-- ---------------------------------------------------------------------------
-- 1. Énumérations : complètes dès maintenant
-- ---------------------------------------------------------------------------
select is(
  enum_range(null::public.membership_status)::text[],
  array['visitor', 'newcomer', 'assembly', 'member', 'child', 'transferred', 'left'],
  'membership_status : les 7 statuts du cahier, dans cet ordre'
);
select is(
  enum_range(null::public.app_role)::text[],
  array['super_admin', 'pastor', 'treasurer', 'tribe_leader', 'dept_leader', 'media', 'welcome', 'member'],
  'app_role : les 8 rôles du cahier, dans cet ordre'
);

-- ---------------------------------------------------------------------------
-- 2. persons
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.persons (id, community_id, user_id, first_name, last_name, sex, email)
     values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000a1',
             '00000000-0000-0000-0000-0000000000f1', 'Fidèle', 'Un', 'female', 'un@test.local') $$,
  'une personne avec son compte est acceptée'
);
select lives_ok(
  $$ insert into public.persons (id, community_id, first_name, last_name, sex, birth_date)
     values ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-0000000000a1',
             'Enfant', 'Un', 'male', '2018-05-01') $$,
  'un enfant sans compte (user_id nul) est accepté'
);
select lives_ok(
  $$ insert into public.persons (community_id, first_name, last_name)
     values ('00000000-0000-0000-0000-0000000000a1', 'Enfant', 'Deux') $$,
  'deux personnes sans compte dans la même communauté sont acceptées'
);
select throws_ok(
  $$ insert into public.persons (community_id, user_id, first_name, last_name)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000f1', 'Doublon', 'Un') $$,
  '23505', null, 'un même compte n''a qu''une fiche par communauté'
);
select lives_ok(
  $$ insert into public.persons (id, community_id, user_id, first_name, last_name)
     values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000b1',
             '00000000-0000-0000-0000-0000000000f1', 'Fidèle', 'Un') $$,
  'le même compte peut avoir une fiche dans une autre communauté (décision 24)'
);
select throws_ok(
  $$ insert into public.persons (community_id, first_name, last_name, sex)
     values ('00000000-0000-0000-0000-0000000000a1', 'X', 'Y', 'autre') $$,
  '23514', null, 'un sexe hors de la liste est refusé'
);
select throws_ok(
  $$ insert into public.persons (community_id, first_name, last_name, email)
     values ('00000000-0000-0000-0000-0000000000a1', 'X', 'Y', 'Majuscules@Test.Local') $$,
  '23514', null, 'un courriel qui n''est pas en minuscules est refusé'
);
select throws_ok(
  $$ insert into public.persons (community_id, first_name, last_name, email)
     values ('00000000-0000-0000-0000-0000000000a1', 'X', 'Y', 'pas-un-courriel') $$,
  '23514', null, 'un courriel sans @ est refusé'
);
select throws_ok(
  $$ insert into public.persons (community_id, first_name, last_name)
     values ('00000000-0000-0000-0000-0000000000a1', '   ', 'Y') $$,
  '23514', null, 'un prénom vide est refusé'
);
select throws_ok(
  $$ insert into public.persons (community_id, first_name, last_name, locale)
     values ('00000000-0000-0000-0000-0000000000a1', 'X', 'Y', 'de') $$,
  '23514', null, 'une langue hors de la liste est refusée'
);

-- ---------------------------------------------------------------------------
-- 3. memberships
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church)
     values ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-0000000000a1',
             '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c1', 'member', true) $$,
  'une appartenance à une église de sa communauté est acceptée'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000b2',
             '00000000-0000-0000-0000-0000000000c1', 'member') $$,
  '23503', null, 'une appartenance à l''église d''une AUTRE communauté est refusée'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status)
     values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2',
             '00000000-0000-0000-0000-0000000000c1', 'member') $$,
  '23503', null, 'la fiche d''une communauté ne peut pas être rattachée à une autre communauté'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000c1', 'visitor') $$,
  '23505', null, 'une seule appartenance active par personne et par église'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status, is_home_church)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3',
             '00000000-0000-0000-0000-0000000000c1', 'visitor', true) $$,
  '23505', null, 'une seule église d''origine active par personne'
);
select lives_ok(
  $$ insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church)
     values ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000a1',
             '00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000c1', 'visitor', false) $$,
  'la même personne peut appartenir à une deuxième église (sans en faire son église d''origine)'
);
select lives_ok(
  $$ update public.memberships set archived_at = now() where id = '00000000-0000-0000-0000-0000000000e2';
     insert into public.memberships (community_id, church_id, person_id, status)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3',
             '00000000-0000-0000-0000-0000000000c1', 'assembly') $$,
  'une appartenance archivée reste en historique ; une nouvelle peut être créée'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000c2', 'membre') $$,
  '22P02', null, 'un statut hors de l''énumération est refusé'
);
select throws_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status, consent_version)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000c2', 'child', 'v1') $$,
  '23514', null, 'une version de consentement sans date est refusée'
);
select lives_ok(
  $$ insert into public.memberships (community_id, church_id, person_id, status, consent_version, consent_at)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000c2', 'child', 'v1', now()) $$,
  'un consentement complet (version et date) est accepté'
);

-- ---------------------------------------------------------------------------
-- 4. member_roles
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, is_lead)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'pastor', true) $$,
  'un pasteur principal (is_lead) sur toute l''église est accepté'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a3',
             '00000000-0000-0000-0000-0000000000e1', 'treasurer') $$,
  '23503', null, 'un rôle dans une autre église que celle de l''appartenance est refusé'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'treasurer') $$,
  '23503', null, 'un rôle déclaré dans une autre communauté est refusé'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, is_lead)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'treasurer', true) $$,
  '23514', null, 'is_lead sur un autre rôle que pastor est refusé'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'pastor') $$,
  '23505', null, 'le même rôle actif deux fois sur le même périmètre est refusé'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, scope_type)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'tribe_leader', 'tribe') $$,
  '23514', null, 'un périmètre « tribe » sans scope_id est refusé'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, scope_id)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'media', '00000000-0000-0000-0000-000000000099') $$,
  '23514', null, 'un périmètre « church » avec un scope_id est refusé'
);
-- V03-10 : un périmètre de tribu désigne un VRAI groupe de la même église (déclencheur)
insert into public.tribes (id, community_id, church_id, name) values
  ('00000000-0000-0000-0000-000000000077', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2', 'Tribu test');
select lives_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'tribe_leader', 'tribe', '00000000-0000-0000-0000-000000000077') $$,
  'un responsable de tribu avec son périmètre est accepté'
);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, is_lead)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'pastor', 'tribe', true) $$,
  '23514', null, 'un pasteur principal limité à une tribu est refusé (is_lead = toute l''église)'
);

-- Un deuxième pasteur principal dans la même église : refusé
insert into public.persons (id, community_id, user_id, first_name, last_name)
values ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000a1',
        '00000000-0000-0000-0000-0000000000f2', 'Pasteur', 'Deux');
insert into public.memberships (id, community_id, church_id, person_id, status)
values ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000a1',
        '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c3', 'member');
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role, is_lead)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e3', 'pastor', true) $$,
  '23505', null, 'un seul pasteur principal actif par église'
);
select lives_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e3', 'pastor') $$,
  'un deuxième pasteur (adjoint, sans is_lead) est accepté'
);

-- ---------------------------------------------------------------------------
-- 5. Un compte supprimé laisse la personne (règle 5) ; rien ne s'efface en cascade
-- ---------------------------------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f2';
select is(
  (select user_id from public.persons where id = '00000000-0000-0000-0000-0000000000c3'),
  null,
  'un compte supprimé laisse la fiche, sans compte'
);
select throws_ok(
  $$ delete from public.persons where id = '00000000-0000-0000-0000-0000000000c1' $$,
  '23503', null, 'une personne qui a des appartenances ne s''efface pas'
);

-- ---------------------------------------------------------------------------
-- 6. Fermé à l'API jusqu'aux politiques de V02-04
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.persons $$, '42501', null, 'anon ne lit pas persons');
select throws_ok($$ select * from public.memberships $$, '42501', null, 'anon ne lit pas memberships');
reset role;

set local role authenticated;
select is_empty($$ select * from public.persons $$, 'un compte connecté ne voit aucune personne (aucune politique)');
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a2',
             '00000000-0000-0000-0000-0000000000e1', 'super_admin') $$,
  '42501', null, 'un compte connecté ne peut pas se donner un rôle (aucune politique)'
);
reset role;

select * from finish();
rollback;
