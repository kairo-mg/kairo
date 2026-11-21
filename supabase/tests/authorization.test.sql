-- V02-03 · Fonctions d'autorisation : current_person_id, has_role, in_scope, is_principal_pastor.
-- Chaque fonction est vérifiée « dans la peau » de personnes fictives (request.jwt.claims), avec un cas autorisé et un
-- cas refusé : non connecté, sans fiche, autre église, autre communauté, rôle ou appartenance archivés, église
-- archivée, communauté suspendue, rôle limité à une tribu, pasteur adjoint.
-- Comment lancer : pnpm test:db. Les données sont créées ici et annulées à la fin (rollback).
begin;
select plan(49);

-- ---------------------------------------------------------------------------
-- Préparation (en tant que propriétaire de la base)
--   Communauté A (active) : églises A1 et A2.  Communauté B (active) : église B1.  Communauté S (suspendue) : S1.
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name, status, cell_id)
select v.id::uuid, v.slug, v.name, v.status, c.id
from (values
  ('00000000-0000-0000-0000-00000000aa01', 'autz-a', 'A', 'active'),
  ('00000000-0000-0000-0000-00000000bb01', 'autz-b', 'B', 'active'),
  ('00000000-0000-0000-0000-00000000cc01', 'autz-s', 'S', 'suspended')
) as v (id, slug, name, status)
cross join kairo.cells c where c.region = 'ca-central';

insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
select v.id::uuid, v.community_id::uuid, c.id, v.slug, v.slug, 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
from (values
  ('00000000-0000-0000-0000-00000000aa11', '00000000-0000-0000-0000-00000000aa01', 'a1'),
  ('00000000-0000-0000-0000-00000000aa12', '00000000-0000-0000-0000-00000000aa01', 'a2'),
  ('00000000-0000-0000-0000-00000000bb11', '00000000-0000-0000-0000-00000000bb01', 'b1'),
  ('00000000-0000-0000-0000-00000000cc11', '00000000-0000-0000-0000-00000000cc01', 's1')
) as v (id, community_id, slug)
cross join kairo.cells c where c.region = 'ca-central';

-- Comptes : f1 pasteur principal A1, f2 pasteur adjoint A1, f3 responsable de tribu A1, f4 accueil A1,
-- f5 responsable de département A1, f6 trésorier A1, f7 fidèle A1 (sans rôle), f8 compte sans fiche,
-- f9 pasteur dans la communauté suspendue, fa super admin A1 au rôle ARCHIVÉ, fb super admin A1 à l'appartenance ARCHIVÉE,
-- fc super admin de B1
insert into auth.users (instance_id, id, aud, role, email)
select '00000000-0000-0000-0000-000000000000', ('00000000-0000-0000-0000-0000000000' || s)::uuid,
       'authenticated', 'authenticated', 'autz-' || s || '@test.local'
from unnest(array['f1','f2','f3','f4','f5','f6','f7','f8','f9','fa','fb','fc']) as s;

insert into public.persons (id, community_id, user_id, first_name, last_name)
select ('00000000-0000-0000-0000-0000000001' || s)::uuid, v.community_id::uuid,
       ('00000000-0000-0000-0000-0000000000' || s)::uuid, 'P', s
from (values
  ('f1', '00000000-0000-0000-0000-00000000aa01'), ('f2', '00000000-0000-0000-0000-00000000aa01'),
  ('f3', '00000000-0000-0000-0000-00000000aa01'), ('f4', '00000000-0000-0000-0000-00000000aa01'),
  ('f5', '00000000-0000-0000-0000-00000000aa01'), ('f6', '00000000-0000-0000-0000-00000000aa01'),
  ('f7', '00000000-0000-0000-0000-00000000aa01'), ('f9', '00000000-0000-0000-0000-00000000cc01'),
  ('fa', '00000000-0000-0000-0000-00000000aa01'), ('fb', '00000000-0000-0000-0000-00000000aa01'),
  ('fc', '00000000-0000-0000-0000-00000000bb01')
) as v (s, community_id);

insert into public.memberships (id, community_id, church_id, person_id, status, archived_at)
select ('00000000-0000-0000-0000-0000000002' || v.s)::uuid, v.community_id::uuid, v.church_id::uuid,
       ('00000000-0000-0000-0000-0000000001' || v.s)::uuid, 'member', v.archived_at
from (values
  ('f1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null::timestamptz),
  ('f2', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('f3', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('f4', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('f5', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('f6', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('f7', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('f9', '00000000-0000-0000-0000-00000000cc01', '00000000-0000-0000-0000-00000000cc11', null),
  ('fa', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', null),
  ('fb', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', now()),
  ('fc', '00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-00000000bb11', null)
) as v (s, community_id, church_id, archived_at);

-- Une fiche dans l'église A2 (même communauté, autre église), pour in_scope
insert into public.memberships (id, community_id, church_id, person_id, status)
values ('00000000-0000-0000-0000-0000000002a2', '00000000-0000-0000-0000-00000000aa01',
        '00000000-0000-0000-0000-00000000aa12', '00000000-0000-0000-0000-0000000001f7', 'visitor');

-- V03-10 : un périmètre de tribu ou de département désigne un VRAI groupe de la même église (déclencheur)
insert into public.tribes (id, community_id, church_id, name) values
  ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'Tribu A');
insert into public.departments (id, community_id, church_id, name) values
  ('00000000-0000-0000-0000-0000000007d1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'Département A');

insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead, archived_at)
select v.community_id::uuid, v.church_id::uuid, ('00000000-0000-0000-0000-0000000002' || v.s)::uuid,
       v.role::public.app_role, v.scope_type, v.scope_id::uuid, v.is_lead, v.archived_at
from (values
  ('f1', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'pastor', 'church', null, true, null::timestamptz),
  ('f2', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'pastor', 'church', null, false, null),
  ('f3', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'tribe_leader', 'tribe', '00000000-0000-0000-0000-0000000007a1', false, null),
  ('f4', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'welcome', 'church', null, false, null),
  ('f5', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'dept_leader', 'department', '00000000-0000-0000-0000-0000000007d1', false, null),
  ('f6', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'treasurer', 'church', null, false, null),
  ('f9', '00000000-0000-0000-0000-00000000cc01', '00000000-0000-0000-0000-00000000cc11', 'pastor', 'church', null, true, null),
  ('fa', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'super_admin', 'church', null, false, now()),
  ('fb', '00000000-0000-0000-0000-00000000aa01', '00000000-0000-0000-0000-00000000aa11', 'super_admin', 'church', null, false, null),
  ('fc', '00000000-0000-0000-0000-00000000bb01', '00000000-0000-0000-0000-00000000bb11', 'super_admin', 'church', null, false, null)
) as v (s, community_id, church_id, role, scope_type, scope_id, is_lead, archived_at);

-- ---------------------------------------------------------------------------
-- 1. Attributs des fonctions (la sécurité se voit dans leur définition)
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('current_person_id', 'has_role', 'in_scope', 'is_principal_pastor')
     and p.prosecdef and p.provolatile = 's' and p.proconfig = array['search_path=""']),
  4,
  'les quatre fonctions sont SECURITY DEFINER, STABLE, avec un search_path vide'
);
select is(has_function_privilege('anon', 'public.has_role(uuid, public.app_role[], uuid)', 'execute'), false, 'anon ne peut pas appeler has_role');
select is(has_function_privilege('anon', 'public.current_person_id(uuid)', 'execute'), false, 'anon ne peut pas appeler current_person_id');
select is(has_function_privilege('anon', 'public.in_scope(uuid)', 'execute'), false, 'anon ne peut pas appeler in_scope');
select is(has_function_privilege('anon', 'public.is_principal_pastor(uuid)', 'execute'), false, 'anon ne peut pas appeler is_principal_pastor');
select is(has_function_privilege('authenticated', 'public.has_role(uuid, public.app_role[], uuid)', 'execute'), true, 'un compte connecté peut appeler has_role (les politiques en ont besoin)');

set local role anon;
select throws_ok($$ select public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor']::public.app_role[]) $$,
  '42501', null, 'anon qui appelle has_role est refusé');
reset role;

set local role authenticated;

-- ---------------------------------------------------------------------------
-- 2. Non connecté (aucune revendication) et compte sans fiche
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '', true);
select is(public.current_person_id('00000000-0000-0000-0000-00000000aa01'), null, 'non connecté : aucune fiche');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor','super_admin','welcome','member']::public.app_role[]), false, 'non connecté : aucun rôle');
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), false, 'non connecté : aucune fiche dans le périmètre');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f8","role":"authenticated","aal":"aal2"}', true);
select is(public.current_person_id('00000000-0000-0000-0000-00000000aa01'), null, 'compte sans fiche : current_person_id est nul');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor']::public.app_role[]), false, 'compte sans fiche : aucun rôle');

-- ---------------------------------------------------------------------------
-- 3. Pasteur principal (f1)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","aal":"aal2"}', true);
select is(public.current_person_id('00000000-0000-0000-0000-00000000aa01'), '00000000-0000-0000-0000-0000000001f1'::uuid, 'current_person_id : sa propre fiche');
select is(public.current_person_id('00000000-0000-0000-0000-00000000bb01'), null, 'current_person_id : aucune fiche dans une autre communauté');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor']::public.app_role[]), true, 'has_role : pasteur dans son église');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['treasurer']::public.app_role[]), false, 'has_role : pas trésorier');
select is(public.has_role('00000000-0000-0000-0000-00000000aa12', array['pastor']::public.app_role[]), false, 'has_role : pas pasteur de l''autre église de sa communauté');
select is(public.has_role('00000000-0000-0000-0000-00000000bb11', array['pastor','super_admin']::public.app_role[]), false, 'has_role : rien dans une autre communauté');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor']::public.app_role[], '00000000-0000-0000-0000-0000000007a1'), true, 'has_role : un rôle sur toute l''église vaut aussi pour une tribu');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', null), false, 'has_role : une liste de rôles nulle ne donne rien');
select is(public.is_principal_pastor('00000000-0000-0000-0000-00000000aa11'), true, 'is_principal_pastor : oui dans son église');
select is(public.is_principal_pastor('00000000-0000-0000-0000-00000000aa12'), false, 'is_principal_pastor : non dans l''autre église');
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), true, 'in_scope : une fiche de son église');
select is(public.in_scope('00000000-0000-0000-0000-0000000002a2'), false, 'in_scope : pas une fiche de l''autre église de sa communauté');
select is(public.in_scope('00000000-0000-0000-0000-0000000002fc'), false, 'in_scope : pas une fiche d''une autre communauté');
select is(public.in_scope('00000000-0000-0000-0000-000000000000'), false, 'in_scope : une appartenance qui n''existe pas');

-- Église archivée : plus aucun droit (on l'archive, puis on remet)
reset role;
update kairo.churches set archived_at = now() where id = '00000000-0000-0000-0000-00000000aa11';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated","aal":"aal2"}', true);
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor']::public.app_role[]), false, 'église archivée : plus aucun rôle');
select is(public.is_principal_pastor('00000000-0000-0000-0000-00000000aa11'), false, 'église archivée : plus pasteur principal');
reset role;
update kairo.churches set archived_at = null where id = '00000000-0000-0000-0000-00000000aa11';
set local role authenticated;

-- ---------------------------------------------------------------------------
-- 4. Pasteur adjoint (f2), responsable de tribu (f3), accueil (f4), département (f5), trésorier (f6), fidèle (f7)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated","aal":"aal2"}', true);
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['pastor']::public.app_role[]), true, 'adjoint : il est pasteur');
select is(public.is_principal_pastor('00000000-0000-0000-0000-00000000aa11'), false, 'adjoint : il n''est PAS pasteur principal (décision 21)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated","aal":"aal2"}', true);
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['tribe_leader']::public.app_role[]), false, 'tribu : sans périmètre, has_role répond NON (sûr par défaut)');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['tribe_leader']::public.app_role[], '00000000-0000-0000-0000-0000000007a1'), true, 'tribu : oui pour SA tribu');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['tribe_leader']::public.app_role[], '00000000-0000-0000-0000-0000000007a2'), false, 'tribu : non pour une autre tribu');
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), false, 'tribu : aucune fiche par in_scope avant les tribus (0.3.0)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated","aal":"aal2"}', true);
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), false, 'accueil : les lignes complètes restent fermées (lot 9)' );

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f5","role":"authenticated","aal":"aal2"}', true);
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), false, 'département : aucune fiche (matrice)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f6","role":"authenticated","aal":"aal2"}', true);
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), false, 'trésorier : aucune fiche (matrice)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f7","role":"authenticated","aal":"aal2"}', true);
select is(public.current_person_id('00000000-0000-0000-0000-00000000aa01'), '00000000-0000-0000-0000-0000000001f7'::uuid, 'fidèle : sa fiche');
select is(public.in_scope('00000000-0000-0000-0000-0000000002f4'), false, 'fidèle : pas la fiche d''un autre');
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['member','pastor','super_admin','welcome']::public.app_role[]), false, 'fidèle : aucun rôle (une appartenance n''est pas un rôle)');

-- ---------------------------------------------------------------------------
-- 5. Archivé, suspendu, autre communauté
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000fa","role":"authenticated","aal":"aal2"}', true);
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['super_admin']::public.app_role[]), false, 'rôle archivé : plus aucun droit');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000fb","role":"authenticated","aal":"aal2"}', true);
select is(public.has_role('00000000-0000-0000-0000-00000000aa11', array['super_admin']::public.app_role[]), false, 'appartenance archivée : son rôle ne compte plus');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f9","role":"authenticated","aal":"aal2"}', true);
select is(public.current_person_id('00000000-0000-0000-0000-00000000cc01'), null, 'communauté suspendue : aucune fiche');
select is(public.has_role('00000000-0000-0000-0000-00000000cc11', array['pastor']::public.app_role[]), false, 'communauté suspendue : aucun rôle');
select is(public.is_principal_pastor('00000000-0000-0000-0000-00000000cc11'), false, 'communauté suspendue : plus pasteur principal');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000fc","role":"authenticated","aal":"aal2"}', true);
select is(public.has_role('00000000-0000-0000-0000-00000000bb11', array['super_admin']::public.app_role[]), true, 'super admin de B : oui dans son église');
select is(public.in_scope('00000000-0000-0000-0000-0000000002f7'), false, 'super admin de B : aucune fiche de la communauté A');

-- ---------------------------------------------------------------------------
-- 6. L'attaque du search_path, et pourquoi elle échoue
--    Quelqu'un crée un opérateur « = » qui répond toujours oui, et le place avant celui de Postgres. Une fonction
--    SECURITY DEFINER SANS search_path vide utiliserait ce faux « = » (avec les droits de son propriétaire) :
--    « p.user_id = auth.uid() » serait vrai pour tout le monde. Avec search_path = '', le vrai « = » est utilisé.
-- ---------------------------------------------------------------------------
reset role;
create schema piege;
create function piege.toujours_vrai(uuid, uuid) returns boolean language sql immutable as 'select true';
create operator piege.= (leftarg = uuid, rightarg = uuid, function = piege.toujours_vrai);
grant usage on schema piege to authenticated;
set local role authenticated;
set local search_path = piege, pg_catalog, public, extensions;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f7","role":"authenticated","aal":"aal2"}', true);
select ok(
  (select '00000000-0000-0000-0000-000000000001'::uuid = '00000000-0000-0000-0000-000000000002'::uuid),
  'garde-fou : dans cette session, le faux « = » répond bien oui à deux identifiants différents'
);
select is(
  public.has_role('00000000-0000-0000-0000-00000000aa11', array['super_admin']::public.app_role[]),
  false,
  'search_path piégé : has_role ne se laisse pas tromper (le fidèle n''a toujours aucun rôle)'
);
reset search_path;
reset role;

select * from finish();
rollback;
