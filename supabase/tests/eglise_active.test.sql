-- V02-13 · Une personne qui administre DEUX églises (multi@test.local : média à Saint-Hyacinthe, super admin à Montréal).
-- L'église active n'est qu'un choix d'écran : dans la BASE, ses droits sont ceux de chaque église, ligne par ligne.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(7);

select tests.authenticate_as('multi@test.local');

select results_eq(
  $$ select id, is_super_admin from public.admin_churches('0a000000-0000-4000-8000-000000000001') $$,
  $$ values ('0c000000-0000-4000-8000-000000000003'::uuid, true), ('0c000000-0000-4000-8000-000000000001'::uuid, false) $$,
  'ses deux églises, triées par nom : Montréal (super admin), puis Saint-Hyacinthe (média)'
);

-- Super admin à Montréal : invite
select lives_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000003', 'nouveau.mtl@test.local', 'N', 'M', 'welcome', encode(sha256('mtl'), 'hex')) $$,
  'Montréal : il invite (super admin)'
);
-- Média à Saint-Hyacinthe : n'invite pas, même en étant super admin ailleurs
select throws_ok(
  $$ select public.create_invitation('0c000000-0000-4000-8000-000000000001', 'nouveau.sh@test.local', 'N', 'S', 'welcome', encode(sha256('sh'), 'hex')) $$,
  '42501', null, 'Saint-Hyacinthe : il n''invite pas (média seulement)'
);

-- Il lit les invitations de Montréal, aucune de Saint-Hyacinthe
select ok((select count(*) from public.invitations where church_id = '0c000000-0000-4000-8000-000000000003') = 1,
  'les invitations de Montréal se lisent');
select is_empty($$ select 1 from public.invitations where church_id = '0c000000-0000-4000-8000-000000000001' $$,
  'aucune invitation de Saint-Hyacinthe');

-- Le journal d'audit : celui de Montréal seulement (super admin de Montréal)
select is_empty($$ select 1 from public.audit_log where church_id = '0c000000-0000-4000-8000-000000000001' $$,
  'aucune ligne du journal de Saint-Hyacinthe');
select tests.clear_authentication();

-- En aal1 (mot de passe seulement) : rien, ni à Montréal ni ailleurs (V02-11)
select tests.authenticate_as('multi@test.local', 'aal1');
select is_empty($$ select 1 from public.invitations $$, 'aal1 : aucune invitation, dans aucune église');
select tests.clear_authentication();

select * from finish();
rollback;
