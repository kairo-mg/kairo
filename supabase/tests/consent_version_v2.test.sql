-- Consentement, version 2 (migration consent_version_v2) : la base accepte v1 (déploiement en cours) et v2, refuse le reste.
begin;
select plan(9);

-- L'accueil crée une fiche sur place : v2 acceptée, version inconnue ou absente refusée
select tests.authenticate_as('accueil@test.local');
select lives_ok($$select public.create_welcome_membership('0c000000-0000-4000-8000-000000000001','Version','Deux','female','v2')$$,
  'accueil : consentement v2 accepté');
select throws_ok($$select public.create_welcome_membership('0c000000-0000-4000-8000-000000000001','Version','Trois','female','v3')$$,
  '23514', null, 'accueil : version inconnue refusée');
select throws_ok($$select public.create_welcome_membership('0c000000-0000-4000-8000-000000000001','Version','Nulle','female',null)$$,
  '23514', null, 'accueil : sans version, refusé');
select lives_ok($$select public.create_member_invitation('0c000000-0000-4000-8000-000000000001','v2.fictif@test.local',repeat('e',64),false)$$,
  'accueil invite');
select tests.clear_authentication();
select ok(exists(select 1 from public.memberships m join public.persons p on p.id = m.person_id
  where p.first_name = 'Version' and p.last_name = 'Deux' and m.consent_version = 'v2' and m.consent_at is not null),
  'la version v2 est enregistrée avec sa date');

-- Le lien personnel : v3 refusée sans consommer l'invitation, puis v2 acceptée
set local role service_role;
select throws_ok($$select * from public.submit_member_invitation('0a000000-0000-4000-8000-000000000001',repeat('e',64),'Invitée','Trois','female',null,'friend','newcomer','v3','[]')$$,
  '23514', null, 'lien personnel : version inconnue refusée');
select lives_ok($$select * from public.submit_member_invitation('0a000000-0000-4000-8000-000000000001',repeat('e',64),'Invitée','Deux','female',null,'friend','newcomer','v2','[]')$$,
  'lien personnel : consentement v2 accepté');
reset role;

-- Les demandes par le code imprimé : la contrainte accepte v1 et v2, rien d'autre
select is((select pg_get_constraintdef(oid) from pg_constraint where conname = 'registration_requests_consent_version_check'),
  'CHECK ((consent_version = ANY (ARRAY[''v1''::text, ''v2''::text])))', 'demandes : v1 ou v2 seulement');
select ok((select count(*) = 1 from pg_constraint where conrelid = 'public.registration_requests'::regclass
  and contype = 'c' and pg_get_constraintdef(oid) like '%consent_version%'), 'demandes : une seule contrainte sur la version');

select * from finish();
rollback;
