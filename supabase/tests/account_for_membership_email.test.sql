-- Le compte d'une fiche, pour reporter le courriel que l'accueil vient d'ajouter (clé secrète seulement).
-- Correctif du 28 décembre 2026 : en production, service_role n'a PAS « select » sur public.memberships ni
-- public.persons ; la Server Action passe donc par account_for_membership_email. Le test retire ces droits (comme en
-- production) avant d'appeler la fonction.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(10);

create temporary table ids on commit drop as
select
  '0c000000-0000-4000-8000-000000000001'::uuid as sh,
  p.user_id as compte,
  m.id as appartenance
from public.persons p
join public.memberships m on m.person_id = p.id and m.church_id = '0c000000-0000-4000-8000-000000000001'
where p.email = 'pasteur@test.local' and m.archived_at is null;
grant select on ids to service_role;

-- 1. Réservée à la clé secrète
select is(has_function_privilege('service_role', 'public.account_for_membership_email(uuid, uuid, text)', 'execute'),
  true, 'autorisé : la clé secrète appelle la fonction');
select is(has_function_privilege('authenticated', 'public.account_for_membership_email(uuid, uuid, text)', 'execute'),
  false, 'refusé : un compte de l''application ne l''appelle pas');
select is(has_function_privilege('anon', 'public.account_for_membership_email(uuid, uuid, text)', 'execute'),
  false, 'refusé : un visiteur ne l''appelle pas');

-- 2. Comme en production : service_role n'a aucun droit sur les tables elles-mêmes
revoke all on public.persons, public.memberships from service_role;
select is(has_table_privilege('service_role', 'public.persons', 'select'), false,
  'comme en production : service_role ne lit pas persons directement');
select is(has_table_privilege('service_role', 'public.memberships', 'select'), false,
  'comme en production : service_role ne lit pas memberships directement');

set local role service_role;
select is(
  public.account_for_membership_email((select sh from ids), (select appartenance from ids), 'pasteur@test.local'),
  (select compte from ids),
  'autorisé : le compte de la fiche qui porte ce courriel, sans droit sur les tables');
select is(
  public.account_for_membership_email((select sh from ids), (select appartenance from ids), '  Pasteur@Test.Local '),
  (select compte from ids),
  'le courriel est comparé en minuscules et sans espaces autour');
select is(
  public.account_for_membership_email((select sh from ids), (select appartenance from ids), 'autre@test.local'),
  null,
  'refusé : rien si la fiche ne porte pas ce courriel');
select is(
  public.account_for_membership_email('0c000000-0000-4000-8000-0000000000ff', (select appartenance from ids),
    'pasteur@test.local'),
  null,
  'refusé : rien pour l''appartenance d''une autre église');
reset role;

update public.memberships set archived_at = now() where id = (select appartenance from ids);
set local role service_role;
select is(
  public.account_for_membership_email((select sh from ids), (select appartenance from ids), 'pasteur@test.local'),
  null,
  'refusé : rien pour une appartenance archivée');
reset role;

select * from finish();
rollback;
