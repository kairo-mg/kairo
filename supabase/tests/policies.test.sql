-- V02-04 · Politiques RLS de persons, memberships et member_roles : qui LIT quoi, et personne n'écrit par l'API.
-- La matrice complète avec les données de test « une personne par rôle » est dans V02-05 ; ici, chaque politique
-- dans la peau de chaque rôle, avec un cas « voit » et un cas « ne voit pas ».
-- Comment lancer : pnpm test:db. Les données sont créées ici et annulées à la fin (rollback).
begin;
select plan(41);

-- ---------------------------------------------------------------------------
-- Préparation : communauté A (églises A1, A2), communauté B (église B1)
--   f1 pasteur principal A1   f2 super admin A1   f3 accueil A1   f4 trésorier A1   f5 et f6 fidèles A1
--   f7 fidèle de A2 seulement   f8 super admin de B1   f9 responsable de tribu A1
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name, cell_id)
select v.id::uuid, v.slug, v.slug, c.id
from (values ('00000000-0000-0000-0000-00000000aa01', 'pol-a'), ('00000000-0000-0000-0000-00000000bb01', 'pol-b')) as v (id, slug)
cross join kairo.cells c where c.region = 'ca-central';

insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
select v.id::uuid, v.community_id::uuid, c.id, v.slug, v.slug, 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
from (values
  ('00000000-0000-0000-0000-00000000aa11', '00000000-0000-0000-0000-00000000aa01', 'a1'),
  ('00000000-0000-0000-0000-00000000aa12', '00000000-0000-0000-0000-00000000aa01', 'a2'),
  ('00000000-0000-0000-0000-00000000bb11', '00000000-0000-0000-0000-00000000bb01', 'b1')
) as v (id, community_id, slug)
cross join kairo.cells c where c.region = 'ca-central';

insert into auth.users (instance_id, id, aud, role, email)
select '00000000-0000-0000-0000-000000000000', ('00000000-0000-0000-0000-0000000000' || s)::uuid,
       'authenticated', 'authenticated', 'pol-' || s || '@test.local'
from unnest(array['f1','f2','f3','f4','f5','f6','f7','f8','f9']) as s;

insert into public.persons (id, community_id, user_id, first_name, last_name)
select ('00000000-0000-0000-0000-0000000001' || s)::uuid,
       case when s = 'f8' then '00000000-0000-0000-0000-00000000bb01' else '00000000-0000-0000-0000-00000000aa01' end::uuid,
       ('00000000-0000-0000-0000-0000000000' || s)::uuid, 'P', s
from unnest(array['f1','f2','f3','f4','f5','f6','f7','f8','f9']) as s;

insert into public.memberships (id, community_id, church_id, person_id, status)
select ('00000000-0000-0000-0000-0000000002' || s)::uuid,
       case when s = 'f8' then '00000000-0000-0000-0000-00000000bb01' else '00000000-0000-0000-0000-00000000aa01' end::uuid,
       case s when 'f7' then '00000000-0000-0000-0000-00000000aa12' when 'f8' then '00000000-0000-0000-0000-00000000bb11'
              else '00000000-0000-0000-0000-00000000aa11' end::uuid,
       ('00000000-0000-0000-0000-0000000001' || s)::uuid, 'member'
from unnest(array['f1','f2','f3','f4','f5','f6','f7','f8','f9']) as s;

-- V03-10 : un périmètre de tribu ou de département désigne un VRAI groupe de la même église (déclencheur)
insert into public.tribes (id, community_id, church_id, name) values
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'Tribu A');

insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
select v.community_id::uuid, v.church_id::uuid, ('00000000-0000-0000-0000-0000000002' || v.s)::uuid,
       v.role::public.app_role, v.scope_type, v.scope_id::uuid, v.is_lead
from (values
  ('f1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'pastor', 'church', null, true),
  ('f2', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'super_admin', 'church', null, false),
  ('f3', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'welcome', 'church', null, false),
  ('f4', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'treasurer', 'church', null, false),
  ('f8', '00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-00000000bb11', 'super_admin', 'church', null, false),
  ('f9', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'tribe_leader', 'tribe', '00000000-0000-0000-0000-0000000007a1', false)
) as v (s, community_id, church_id, role, scope_type, scope_id, is_lead);

-- Les personnes de l'église A1 : f1 à f6 et f9 (7). f7 est seulement dans A2 ; f8 est dans l'autre communauté.

-- ---------------------------------------------------------------------------
-- 1. Les politiques existent, en lecture seulement
-- ---------------------------------------------------------------------------
select policies_are('public', 'persons', array['persons_select_self', 'persons_select_in_scope', 'persons_select_household_child'], 'persons : trois politiques de lecture (V03-05 : le parent)');
select policies_are('public', 'memberships', array['memberships_select_self', 'memberships_select_in_scope', 'memberships_select_household_child'], 'memberships : trois politiques de lecture (V03-05 : le parent)');
select policies_are('public', 'member_roles', array['member_roles_select_self', 'member_roles_select_church_admins'], 'member_roles : deux politiques de lecture');
select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('persons', 'memberships', 'member_roles') and cmd <> 'SELECT'),
  0,
  'aucune politique d''écriture sur ces trois tables (V02-09, V02-10, V02-14 et 0.3.0 les ajouteront)'
);

-- ---------------------------------------------------------------------------
-- 2. Non connecté
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.persons $$, '42501', null, 'anon : aucun droit sur persons');
select throws_ok($$ select * from public.member_roles $$, '42501', null, 'anon : aucun droit sur member_roles');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '', true);
select is_empty($$ select 1 from public.persons $$, 'sans session : aucune personne');
select is_empty($$ select 1 from public.memberships $$, 'sans session : aucune appartenance');

-- ---------------------------------------------------------------------------
-- 3. Fidèle (f5) : sa fiche, rien d'autre
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f5","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select id from public.persons $$, array['00000000-0000-0000-0000-0000000001f5'::uuid], 'fidèle : seulement sa propre fiche');
select results_eq($$ select id from public.memberships $$, array['00000000-0000-0000-0000-0000000002f5'::uuid], 'fidèle : seulement sa propre appartenance');
select is_empty($$ select 1 from public.member_roles $$, 'fidèle : aucun rôle (il n''en a pas)');
select is_empty($$ select 1 from public.persons where id = '00000000-0000-0000-0000-0000000001f6' $$, 'fidèle : pas la fiche d''un autre fidèle de son église');

-- ---------------------------------------------------------------------------
-- 4. Trésorier (f4) et responsable de tribu (f9) : leur fiche seulement (matrice ; tribu en 0.3.0)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select id from public.persons $$, array['00000000-0000-0000-0000-0000000001f4'::uuid], 'trésorier : sa fiche seulement (il ne voit pas les fiches)');
select results_eq($$ select role::text from public.member_roles $$, array['treasurer'], 'trésorier : son propre rôle seulement');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f9","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select id from public.persons $$, array['00000000-0000-0000-0000-0000000001f9'::uuid], 'responsable de tribu : sa fiche seulement, avant les tribus (0.3.0)');

-- ---------------------------------------------------------------------------
-- 5. Accueil (f3) : les fiches de son église, pas les rôles des autres
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.persons), 1, 'accueil : sa propre personne complète seulement');
select is((select count(*)::int from public.memberships), 1, 'accueil : sa propre appartenance complète seulement');
select is_empty($$ select 1 from public.persons where id in ('00000000-0000-0000-0000-0000000001f7', '00000000-0000-0000-0000-0000000001f8') $$,
  'accueil : ni l''autre église de sa communauté, ni l''autre communauté');
select results_eq($$ select role::text from public.member_roles $$, array['welcome'], 'accueil : son rôle seulement, pas ceux des autres');

-- ---------------------------------------------------------------------------
-- 6. Pasteur principal (f1) et super admin (f2) : les fiches et les rôles de leur église
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.persons), 7, 'pasteur : les 7 personnes de son église');
select is((select count(*)::int from public.member_roles), 5, 'pasteur : les 5 rôles de son église');
select is_empty($$ select 1 from public.memberships where church_id <> '00000000-0000-0000-0000-00000000aa11' $$, 'pasteur : aucune appartenance d''une autre église');
select is_empty($$ select 1 from public.member_roles where church_id <> '00000000-0000-0000-0000-00000000aa11' $$, 'pasteur : aucun rôle d''une autre église');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated","aal":"aal2"}', true);
select is((select count(*)::int from public.persons), 7, 'super admin : les 7 personnes de son église');
select is((select count(*)::int from public.member_roles), 5, 'super admin : les 5 rôles de son église');

-- ---------------------------------------------------------------------------
-- 7. Super admin de l'autre communauté (f8) : rien de la communauté A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f8","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select id from public.persons $$, array['00000000-0000-0000-0000-0000000001f8'::uuid], 'super admin de B : sa fiche seulement, rien de A');
select results_eq($$ select church_id from public.memberships $$, array['00000000-0000-0000-0000-00000000bb11'::uuid], 'super admin de B : les appartenances de son église seulement');

-- ---------------------------------------------------------------------------
-- 8. Personne n'écrit par l'API, même le pasteur principal (V02-14 ajoutera l'attribution des rôles, avec aal2)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', '00000000-0000-0000-0000-0000000002f5', 'treasurer') $$,
  '42501', null, 'pasteur principal : ne peut pas encore attribuer un rôle par l''API'
);
select throws_ok($$ update public.persons set first_name = 'X' where id = '00000000-0000-0000-0000-0000000001f5' $$,
  '42501', null, 'pasteur principal : ne peut pas modifier une fiche par l''API');
select throws_ok($$ delete from public.memberships where id = '00000000-0000-0000-0000-0000000002f5' $$,
  '42501', null, 'pasteur principal : ne peut pas effacer une appartenance');
select throws_ok(
  $$ insert into public.persons (community_id, first_name, last_name) values ('00000000-0000-0000-0000-00000000aa01', 'X', 'Y') $$,
  '42501', null, 'pasteur principal : ne peut pas créer une fiche par l''API'
);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated","aal":"aal2"}', true);
select throws_ok(
  $$ insert into public.member_roles (community_id, church_id, membership_id, role)
     values ('00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', '00000000-0000-0000-0000-0000000002f2', 'pastor') $$,
  '42501', null, 'super admin : ne peut pas se donner un rôle sensible (décision 21)'
);
select throws_ok($$ update public.member_roles set is_lead = true where membership_id = '00000000-0000-0000-0000-0000000002f2' $$,
  '42501', null, 'super admin : ne peut pas se faire pasteur principal');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f5","role":"authenticated","aal":"aal2"}', true);
select throws_ok($$ update public.persons set first_name = 'X' where id = '00000000-0000-0000-0000-0000000001f5' $$,
  '42501', null, 'fidèle : ne modifie pas sa fiche par l''API (l''espace « Moi » arrive en 0.6.0)');
select throws_ok($$ update public.memberships set status = 'member' where id = '00000000-0000-0000-0000-0000000002f5' $$,
  '42501', null, 'fidèle : ne change pas son statut');
reset role;

-- ---------------------------------------------------------------------------
-- 9. Les données n'ont pas bougé (garde-fou)
-- ---------------------------------------------------------------------------
select is((select count(*)::int from public.member_roles where community_id = '00000000-0000-0000-0000-00000000aa01'), 5, 'aucun rôle ajouté');
select is((select first_name from public.persons where id = '00000000-0000-0000-0000-0000000001f5'), 'P', 'aucune fiche modifiée');
select is((select count(*)::int from public.memberships where community_id = '00000000-0000-0000-0000-00000000aa01'), 8, 'aucune appartenance effacée');

-- ---------------------------------------------------------------------------
-- 10. Une appartenance archivée n'ouvre plus de droit (le rôle de l'accueil tombe avec elle)
-- ---------------------------------------------------------------------------
update public.memberships set archived_at = now() where id = '00000000-0000-0000-0000-0000000002f3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated","aal":"aal2"}', true);
select results_eq($$ select id from public.persons $$, array['00000000-0000-0000-0000-0000000001f3'::uuid], 'accueil dont l''appartenance est archivée : plus que sa propre fiche');
reset role;

-- La fonction d'aide
select is(has_function_privilege('anon', 'public.person_in_scope(uuid)', 'execute'), false, 'anon ne peut pas appeler person_in_scope');
select is(
  (select p.prosecdef and p.provolatile = 's' and p.proconfig = array['search_path=""'] from pg_proc p where p.oid = 'public.person_in_scope(uuid)'::regprocedure),
  true,
  'person_in_scope : SECURITY DEFINER, STABLE, search_path vide'
);

select * from finish();
rollback;
