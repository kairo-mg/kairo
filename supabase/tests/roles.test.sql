-- V02-14 · Rôles : attribution, retrait, propositions, pasteur principal (décision 21). Le tableau « refusé / autorisé »
-- de la fiche, cas par cas. Appartenances (seed.sql) : ae…02 pasteur PRINCIPAL, ae…03 adjoint, ae…04 super admin,
-- ae…05 trésorier, ae…06 accueil, ae…09 fidèle sans rôle (Saint-Hyacinthe) ; ae…0b fidèle d'Église test ;
-- ae000001…01 et …02 : multi@ à Saint-Hyacinthe (média) et à Montréal (super admin).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(46);

-- ---------------------------------------------------------------------------
-- 1. Le super admin ne se donne ni ne donne de rôle sensible
-- ---------------------------------------------------------------------------
select tests.authenticate_as('superadmin@test.local');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000004', 'treasurer') $$,
  '42501', null, 'super admin se donne treasurer : refusé');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000004', 'pastor') $$,
  '42501', null, 'super admin se donne pastor : refusé');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'treasurer') $$,
  '42501', null, 'super admin donne treasurer à un second compte : refusé');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'pastor') $$,
  '42501', null, 'super admin donne pastor à un second compte : refusé');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'tribe_leader', 'tribe', 'd0000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'super admin nomme un responsable de tribu : refusé (il ne peut que proposer)');
select throws_ok($$ select public.transfer_principal_pastor('ae000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'super admin se donne is_lead (transfert) : refusé');
select throws_ok($$ select public.revoke_role('af000000-0000-4000-8000-000000000005') $$,
  '42501', null, 'super admin retire le rôle de trésorier : refusé');

-- Les rôles non sensibles : oui, mais pas à lui-même
select lives_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'media') $$,
  'super admin donne « média » à un fidèle : autorisé');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000004', 'welcome') $$,
  '42501', null, 'super admin se donne « accueil » : refusé (jamais à soi-même)');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'member') $$,
  '23514', null, 'le rôle « member » ne s''attribue pas');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'media', 'tribe', 'd0000000-0000-4000-8000-000000000001') $$,
  '23514', null, '« média » vaut pour toute l''église : un périmètre de tribu est refusé');

-- Aucune écriture directe, même pour lui
select throws_ok($$ insert into public.member_roles (community_id, church_id, membership_id, role) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009', 'treasurer') $$,
  '42501', null, 'écriture directe dans member_roles : refusée');
select throws_ok($$ update public.member_roles set is_lead = true where id = 'af000000-0000-4000-8000-000000000004' $$,
  '42501', null, 'modification directe de member_roles : refusée');

-- ---------------------------------------------------------------------------
-- 2. Le super admin propose, le pasteur principal confirme
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.propose_role('ae000000-0000-4000-8000-000000000009', 'treasurer') $$,
  'super admin propose « trésorier » pour le fidèle : autorisé');
select throws_ok($$ select public.propose_role('ae000000-0000-4000-8000-000000000009', 'treasurer') $$,
  '23505', null, 'la même proposition deux fois : refusée');
select throws_ok($$ select public.propose_role('ae000000-0000-4000-8000-000000000009', 'welcome') $$,
  '23514', null, 'proposer un rôle non sensible : refusé (il s''attribue directement)');
select throws_ok($$ select public.propose_role('ae000000-0000-4000-8000-000000000004', 'treasurer') $$,
  '42501', null, 'se proposer soi-même : refusé');
select throws_ok($$ select public.propose_role('ae000000-0000-4000-8000-000000000005', 'treasurer') $$,
  '23505', null, 'proposer un rôle que la personne a déjà : refusé');
select throws_ok($$ insert into public.role_proposals (community_id, church_id, membership_id, role, proposed_by_person_id) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ae000000-0000-4000-8000-000000000009', 'pastor', 'ad000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'écriture directe dans role_proposals : refusée');
select ok((select count(*) from public.role_proposals where status = 'pending') = 1, 'super admin : il voit sa proposition');
select results_eq(
  $$ select kind, email from public.role_change_recipients('0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000009') order by kind $$,
  $$ values ('person', 'fidele@test.local'), ('principal', 'pasteur@test.local') $$,
  'avis : au pasteur principal et à la personne concernée');
select tests.clear_authentication();

-- Avant la confirmation, le fidèle n'a rien de sensible
select tests.authenticate_as('fidele@test.local');
select is(public.has_role('0c000000-0000-4000-8000-000000000001', array['treasurer']::public.app_role[]), false,
  'avant la confirmation : pas trésorier (ne lit aucun don nominatif)');
select is_empty($$ select 1 from public.role_proposals $$, 'le fidèle ne voit pas les propositions');
select is_empty($$ select * from public.role_change_recipients('0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000009') $$,
  'le fidèle n''obtient aucun destinataire');
select tests.clear_authentication();

select tests.authenticate_as('accueil@test.local');
select is_empty($$ select 1 from public.role_proposals $$, 'l''accueil ne voit pas les propositions');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000009', 'welcome') $$,
  '42501', null, 'l''accueil n''attribue aucun rôle');
select tests.clear_authentication();

-- Le pasteur PRINCIPAL confirme
select tests.authenticate_as('pasteur@test.local');
select lives_ok(
  $$ select public.decide_role_proposal((select id from public.role_proposals where status = 'pending'), true) $$,
  'le pasteur principal confirme la proposition');
select ok(exists (select 1 from public.member_roles where membership_id = 'ae000000-0000-4000-8000-000000000009' and role = 'treasurer' and archived_at is null),
  'après la confirmation : le rôle est écrit');
select results_eq($$ select status from public.role_proposals $$, array['confirmed'], 'la proposition est « confirmée »');
select tests.clear_authentication();

select tests.authenticate_as('fidele@test.local');
select is(public.has_role('0c000000-0000-4000-8000-000000000001', array['treasurer']::public.app_role[]), true,
  'après la confirmation : trésorier');
select tests.clear_authentication();

-- Journalisé : le rôle écrit et la proposition décidée
select ok(exists (select 1 from public.audit_log where table_name = 'member_roles' and action = 'insert'
  and after ->> 'membership_id' = 'ae000000-0000-4000-8000-000000000009' and after ->> 'role' = 'treasurer'),
  'audit_log : l''attribution est journalisée');
select ok(exists (select 1 from public.audit_log where table_name = 'role_proposals' and action = 'update'
  and after ->> 'status' = 'confirmed'), 'audit_log : la confirmation est journalisée');

-- ---------------------------------------------------------------------------
-- 3. Le pasteur principal attribue et retire, avec aal2 seulement ; pas l'adjoint ; pas à lui-même
-- ---------------------------------------------------------------------------
select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000006', 'pastor') $$,
  'pasteur principal donne « pasteur » à l''accueil : autorisé');
select lives_ok($$ select public.revoke_role((select id from public.member_roles where membership_id = 'ae000000-0000-4000-8000-000000000006' and role = 'pastor' and archived_at is null)) $$,
  'pasteur principal retire ce rôle : autorisé (archivé)');
select ok(exists (select 1 from public.member_roles where membership_id = 'ae000000-0000-4000-8000-000000000006' and role = 'pastor' and archived_at is not null),
  'le rôle retiré est ARCHIVÉ, pas effacé (règle 5)');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000002', 'treasurer') $$,
  '42501', null, 'pasteur principal se donne « trésorier » : refusé (jamais à soi-même)');
select throws_ok($$ select public.revoke_role('af000000-0000-4000-8000-000000000002') $$,
  '42501', null, 'pasteur principal retire son propre rôle : refusé (transfert)');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-00000000000b', 'media') $$,
  '42501', null, 'un rôle dans une AUTRE église (Église test) : refusé');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local', 'aal1');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000006', 'treasurer') $$,
  '42501', null, 'pasteur principal en aal1 (mot de passe seulement) : refusé');
select tests.clear_authentication();

select tests.authenticate_as('adjoint@test.local');
select throws_ok($$ select public.grant_role('ae000000-0000-4000-8000-000000000006', 'treasurer') $$,
  '42501', null, 'pasteur ADJOINT attribue un rôle sensible : refusé');
select throws_ok($$ select public.transfer_principal_pastor('ae000000-0000-4000-8000-000000000003') $$,
  '42501', null, 'transfert de is_lead par un autre que le pasteur principal : refusé');
select tests.clear_authentication();

-- multi@ est super admin à Montréal, média à Saint-Hyacinthe : il ne propose rien à Saint-Hyacinthe
select tests.authenticate_as('multi@test.local');
select throws_ok($$ select public.propose_role('ae000000-0000-4000-8000-000000000009', 'pastor') $$,
  '42501', null, 'super admin d''une autre église de la communauté : ne propose rien ici');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. Le pasteur principal : désigné une fois (clé secrète), puis transféré par lui seul
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.designate_first_principal_pastor(uuid, uuid)', 'execute'), false,
  'designate_first_principal_pastor : interdit à authenticated');
set local role service_role;
select throws_ok($$ select public.designate_first_principal_pastor('0c000000-0000-4000-8000-000000000001', 'ad000000-0000-4000-8000-000000000003') $$,
  '23505', null, 'désigner un premier pasteur principal quand il y en a déjà un : refusé');
reset role;

select tests.authenticate_as('pasteur@test.local');
select lives_ok($$ select public.transfer_principal_pastor('ae000000-0000-4000-8000-000000000003') $$,
  'le pasteur principal transfère à l''adjoint : autorisé');
select tests.clear_authentication();
select results_eq(
  $$ select membership_id from public.member_roles where church_id = '0c000000-0000-4000-8000-000000000001' and is_lead and archived_at is null $$,
  array['ae000000-0000-4000-8000-000000000003'::uuid], 'un seul pasteur principal, l''adjoint ; l''ancien reste pasteur');

select * from finish();
rollback;
