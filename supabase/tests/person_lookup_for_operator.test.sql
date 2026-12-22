-- La fiche d'une personne par son courriel, pour le script d'ouverture d'une église (clé secrète seulement).
-- Correctif du 22 décembre 2026 : en production, service_role n'a PAS « select » sur public.persons ; le script passe
-- donc par person_by_email_for_church. Le test retire ce droit (comme en production) avant d'appeler la fonction.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(9);

create temporary table ids on commit drop as
select
  '0c000000-0000-4000-8000-000000000001'::uuid as sh,
  (select id from public.persons where email = 'pasteur@test.local') as pasteur,
  (select community_id from kairo.churches where id = '0c000000-0000-4000-8000-000000000001') as communaute;
grant select on ids to service_role;

-- Une autre communauté, avec une fiche au même courriel : elle ne doit jamais sortir
insert into kairo.communities (id, slug, name, cell_id)
select '0f000000-0000-4000-8000-00000000c0de', 'autre-communaute-lookup', 'Autre communauté', c.id
from kairo.cells c where c.region = 'ca-central';
insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '0f000000-0000-4000-8000-00000000e611', '0f000000-0000-4000-8000-00000000c0de', c.id, 'autre-eglise-lookup',
       'Autre église', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells c where c.region = 'ca-central';
insert into public.persons (community_id, first_name, last_name, email)
values ('0f000000-0000-4000-8000-00000000c0de', 'Homonyme', 'Ailleurs', 'pasteur@test.local');

-- 1. Réservée à la clé secrète
select is(has_function_privilege('service_role', 'public.person_by_email_for_church(uuid, text)', 'execute'),
  true, 'autorisé : la clé secrète appelle la fonction');
select is(has_function_privilege('authenticated', 'public.person_by_email_for_church(uuid, text)', 'execute'),
  false, 'refusé : un compte de l''application ne l''appelle pas');
select is(has_function_privilege('anon', 'public.person_by_email_for_church(uuid, text)', 'execute'),
  false, 'refusé : un visiteur ne l''appelle pas');

-- 2. Comme en production : service_role n'a aucun droit sur la table elle-même
revoke all on public.persons from service_role;
select is(has_table_privilege('service_role', 'public.persons', 'select'), false,
  'comme en production : service_role ne lit pas persons directement');

set local role service_role;
select results_eq(
  $$ select id from public.person_by_email_for_church((select sh from ids), 'pasteur@test.local') $$,
  $$ select pasteur from ids $$,
  'la fiche du courriel, dans la communauté de l''église seulement (sans droit sur la table)');
select results_eq(
  $$ select id from public.person_by_email_for_church((select sh from ids), '  Pasteur@Test.Local ') $$,
  $$ select pasteur from ids $$,
  'le courriel est comparé en minuscules et sans espaces autour');
select is_empty(
  $$ select 1 from public.person_by_email_for_church((select sh from ids), 'personne@test.local') $$,
  'aucun résultat pour un courriel inconnu');
select is_empty(
  $$ select 1 from public.person_by_email_for_church('0c000000-0000-4000-8000-0000000000ff', 'pasteur@test.local') $$,
  'aucun résultat pour une église inconnue');
select results_eq(
  $$ select first_name from public.person_by_email_for_church('0f000000-0000-4000-8000-00000000e611', 'pasteur@test.local') $$,
  array['Homonyme'],
  'l''autre communauté ne voit que sa propre fiche');
reset role;

select * from finish();
rollback;
