-- Lot R8 · Remplacement d'urgence du pasteur principal ou d'un super admin (décision 37).
-- Les mesures du « bris de glace » : contacts de confiance, confirmation par un autre canal, délai de 72 heures, deux
-- signatures chez Kaïro, motif obligatoire, journal. Sur les données de test (seed.sql, église saint-hyacinthe).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(50);

-- Les personnes et l'église, par leur courriel (seed.sql)
create temporary table ids on commit drop as
select
  '0c000000-0000-4000-8000-000000000001'::uuid as sh,
  '0c000000-0000-4000-8000-000000000002'::uuid as autre,
  (select id from public.persons where email = 'pasteur@test.local') as pasteur,
  (select id from public.persons where email = 'adjoint@test.local') as adjoint,
  (select id from public.persons where email = 'superadmin@test.local') as superadmin,
  (select id from public.persons where email = 'accueil@test.local') as accueil,
  (select id from public.persons where email = 'tresorier@test.local') as tresorier,
  (select id from public.persons where email = 'media@test.local') as media,
  (select id from public.persons where email = 'fidele@test.local') as fidele,
  (select id from public.persons where email = 'fidele-test@test.local') as fidele_autre;
grant select on ids to service_role, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Réservé à la clé secrète ; aucune lecture ni écriture directe des tables
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.request_emergency_replacement(uuid, text, uuid, uuid, text, text)', 'execute'),
  false, 'refusé : un compte de l''application ne demande pas de remplacement');
select is(has_function_privilege('anon', 'public.apply_emergency_replacement(uuid, text)', 'execute'),
  false, 'refusé : un visiteur n''applique pas de remplacement');
select is(has_function_privilege('authenticated', 'public.add_trusted_contact(uuid, uuid, text, text)', 'execute'),
  false, 'refusé : un compte de l''application n''ajoute pas de contact de confiance');
select is(has_function_privilege('authenticated', 'public.emergency_replacement_recipients(uuid)', 'execute'),
  false, 'refusé : un compte de l''application ne lit pas les destinataires');
select is(has_function_privilege('service_role', 'public.request_emergency_replacement(uuid, text, uuid, uuid, text, text)', 'execute'),
  true, 'autorisé : la clé secrète demande un remplacement');
select is(has_function_privilege('authenticated', 'public.emergency_overview(uuid)', 'execute'),
  false, 'refusé : un compte de l''application ne lit pas l''état d''urgence (coordonnées des contacts)');
select is(has_function_privilege('authenticated', 'public.emergency_request_summary(uuid)', 'execute'),
  false, 'refusé : un compte de l''application ne lit pas le résumé d''une demande');
select is(has_table_privilege('authenticated', 'public.emergency_replacements', 'select'), false,
  'refusé : l''application ne lit pas les demandes');
select is(has_table_privilege('authenticated', 'public.church_trusted_contacts', 'select'), false,
  'refusé : l''application ne lit pas les contacts de confiance');
select is(has_table_privilege('service_role', 'public.emergency_replacements', 'insert'), false,
  'refusé : même la clé secrète n''écrit pas directement une demande (les fonctions seulement)');
select is(has_table_privilege('service_role', 'public.church_trusted_contacts', 'update'), false,
  'refusé : même la clé secrète ne modifie pas directement un contact');

select tests.authenticate_as('superadmin@test.local');
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select pasteur from ids),
       (select superadmin from ids), 'Le pasteur est injoignable depuis un mois', 'Opérateur A') $$,
  '42501', null, 'refusé : le super admin de l''église ne remplace pas le pasteur principal lui-même');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Contacts de confiance : au moins deux, membres de l'église
-- ---------------------------------------------------------------------------
set local role service_role;
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select pasteur from ids),
       (select adjoint from ids), 'Le pasteur est injoignable depuis un mois', 'Opérateur A') $$,
  '23514', null, 'refusé : aucune demande sans au moins deux contacts de confiance');
select throws_ok(
  $$ select public.add_trusted_contact((select sh from ids), (select fidele_autre from ids), 'Ancienne', 'Opérateur A') $$,
  'P0002', null, 'refusé : un contact de confiance est membre de l''église');
select lives_ok(
  $$ select public.add_trusted_contact((select sh from ids), (select accueil from ids), 'Ancien, conseil de l''église', 'Opérateur A') $$,
  'autorisé : un premier contact de confiance');
select lives_ok(
  $$ select public.add_trusted_contact((select sh from ids), (select tresorier from ids), 'Trésorier depuis 10 ans', 'Opérateur A') $$,
  'autorisé : un deuxième contact de confiance');
select lives_ok(
  $$ select public.add_trusted_contact((select sh from ids), (select adjoint from ids), 'Pasteur adjoint', 'Opérateur A') $$,
  'autorisé : un troisième contact de confiance');
select throws_ok(
  $$ select public.add_trusted_contact((select sh from ids), (select accueil from ids), 'Encore', 'Opérateur A') $$,
  '23505', null, 'refusé : la même personne deux fois');

reset role;
-- Les contacts enregistrés (le propriétaire de la base les lit ; la clé secrète, non)
create temporary table contacts on commit drop as
select max(t.id::text) filter (where m.person_id = i.accueil)::uuid as accueil,
       max(t.id::text) filter (where m.person_id = i.adjoint)::uuid as adjoint,
       max(t.id::text) filter (where m.person_id = i.tresorier)::uuid as tresorier
from public.church_trusted_contacts t join public.memberships m on m.id = t.membership_id cross join ids i;
grant select on contacts to service_role;
set local role service_role;

-- ---------------------------------------------------------------------------
-- 3. La demande : le bon rôle, une autre personne, un motif, une seule à la fois
-- ---------------------------------------------------------------------------
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select adjoint from ids),
       (select media from ids), 'Le pasteur est injoignable depuis un mois', 'Opérateur A') $$,
  'P0002', null, 'refusé : l''adjoint n''est pas pasteur principal');
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select pasteur from ids),
       (select pasteur from ids), 'Le pasteur est injoignable depuis un mois', 'Opérateur A') $$,
  '23514', null, 'refusé : le rôle va à une autre personne');
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select pasteur from ids),
       (select adjoint from ids), 'Urgent', 'Opérateur A') $$,
  '23514', null, 'refusé : un motif de moins de 10 caractères');
select lives_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select pasteur from ids),
       (select adjoint from ids), 'Le pasteur est injoignable depuis un mois (demande écrite du conseil)', 'Opérateur A') $$,
  'autorisé : la demande, avec deux contacts autres que les personnes concernées');
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'principal_pastor', (select pasteur from ids),
       (select media from ids), 'Une deuxième demande pour le même rôle', 'Opérateur A') $$,
  '23505', null, 'refusé : une deuxième demande pour le même rôle');
reset role;

create temporary table demande on commit drop as
select id from public.emergency_replacements where church_id = '0c000000-0000-4000-8000-000000000001' and role = 'principal_pastor';
grant select on demande to service_role;

select is(
  (select effective_after - requested_at from public.emergency_replacements where id = (select id from demande)),
  interval '72 hours', 'le délai de 72 heures est posé par la base');

-- ---------------------------------------------------------------------------
-- 4. La confirmation : un contact de confiance, un autre canal, un autre opérateur
-- ---------------------------------------------------------------------------
set local role service_role;
select is(
  (select public.emergency_request_summary((select id from demande)) ->> 'outgoing'),
  (select first_name || ' ' || last_name from public.persons where id = (select pasteur from ids)),
  'autorisé : la clé secrète lit le résumé de la demande (noms pour les avis)');
select throws_ok(
  $$ select public.apply_emergency_replacement((select id from demande), 'Opérateur B') $$,
  '23514', null, 'refusé : pas d''application sans confirmation');
select throws_ok(
  $$ select public.confirm_emergency_replacement((select id from demande),
       (select accueil from contacts), 'telephone', ' opérateur a ') $$,
  '23514', null, 'refusé : la même personne ne demande et ne confirme pas (deux signatures)');
select throws_ok(
  $$ select public.confirm_emergency_replacement((select id from demande),
       (select adjoint from contacts), 'telephone', 'Opérateur B') $$,
  '23514', null, 'refusé : la personne qui reçoit le rôle ne confirme pas sa propre demande');
select throws_ok(
  $$ select public.confirm_emergency_replacement((select id from demande),
       (select accueil from contacts), 'courriel', 'Opérateur B') $$,
  '23514', null, 'refusé : un courriel n''est pas un autre canal');
select lives_ok(
  $$ select public.confirm_emergency_replacement((select id from demande),
       (select accueil from contacts), 'telephone', 'Opérateur B') $$,
  'autorisé : confirmée au téléphone par un contact de confiance, signée par un autre opérateur');
select throws_ok(
  $$ select public.apply_emergency_replacement((select id from demande), 'Opérateur B') $$,
  '23514', null, 'refusé : pas d''application avant 72 heures');
reset role;

-- ---------------------------------------------------------------------------
-- 5. Après 72 heures : l'ancien rôle archivé, le nouveau pasteur principal, les délégations à revoir
-- ---------------------------------------------------------------------------
-- Le temps passe (propriétaire de la base) ; une délégation donnée par l'ancien pasteur principal
update public.emergency_replacements
set requested_at = requested_at - interval '73 hours', effective_after = effective_after - interval '73 hours',
    confirmed_at = confirmed_at - interval '72 hours'
where id = (select id from demande);
insert into public.sensitive_access_grants (community_id, church_id, grantee_membership_id, scope, granted_by, reason)
select m.community_id, m.church_id, m.id, 'pastoral_notes', (select pasteur from ids), 'Suivi des visites du mois'
from public.memberships m where m.person_id = (select superadmin from ids) and m.church_id = (select sh from ids);

set local role service_role;
select is(
  (select jsonb_array_length(public.apply_emergency_replacement((select id from demande), 'Opérateur B') -> 'grants_to_review')),
  1, 'autorisé : appliqué après 72 heures ; la délégation donnée par l''ancien titulaire est à revoir');
select throws_ok(
  $$ select public.apply_emergency_replacement((select id from demande), 'Opérateur B') $$,
  '23514', null, 'refusé : une demande appliquée ne s''applique pas deux fois');
select throws_ok(
  $$ select public.cancel_emergency_replacement((select id from demande), 'Opérateur A', 'Trop tard') $$,
  '23514', null, 'refusé : une demande appliquée ne s''annule pas');
reset role;

select is(
  (select r.archived_at is not null and not r.is_lead from public.member_roles r
   join public.memberships m on m.id = r.membership_id
   where m.person_id = (select pasteur from ids) and r.id = (select outgoing_role_id from public.emergency_replacements where id = (select id from demande))),
  true, 'l''ancien rôle de pasteur principal est archivé, pas effacé');
select is(
  (select count(*)::int from public.member_roles r join public.memberships m on m.id = r.membership_id
   where m.person_id = (select adjoint from ids) and r.church_id = (select sh from ids) and r.is_lead and r.archived_at is null),
  1, 'le pasteur adjoint est le nouveau pasteur principal');
select is(
  (select count(*)::int from public.member_roles r where r.church_id = (select sh from ids) and r.is_lead and r.archived_at is null),
  1, 'toujours un seul pasteur principal dans l''église');

select tests.authenticate_as('pasteur@test.local');
select is(public.is_principal_pastor((select sh from ids)), false, 'refusé : l''ancien titulaire n''a plus le rôle');
select tests.clear_authentication();
select tests.authenticate_as('adjoint@test.local');
select is(public.is_principal_pastor((select sh from ids)), true, 'autorisé : le nouveau pasteur principal a le rôle');
select tests.clear_authentication();

select results_eq(
  $$ select action || ' ' || actor_db_role from public.audit_log
     where table_name = 'emergency_replacements' and row_id = (select id from demande) and actor_db_role = 'service_role'
     order by at, action $$,
  array['insert service_role', 'update service_role', 'update service_role'],
  'la demande, la confirmation et l''application sont journalisées');

-- ---------------------------------------------------------------------------
-- 6. Un super admin : la demande, les destinataires de l'avis, l'annulation
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'super_admin', (select superadmin from ids),
       (select media from ids), 'Le super admin a perdu son téléphone et ses codes de secours', 'Opérateur A') $$,
  'autorisé : la demande pour un super admin');
reset role;
create temporary table demande_sa on commit drop as
select id from public.emergency_replacements where role = 'super_admin';
grant select on demande_sa to service_role;
set local role service_role;
select results_eq(
  $$ select kind || ' ' || email from public.emergency_replacement_recipients(
       (select id from demande_sa))
     order by kind, email $$,
  array['incoming media@test.local', 'leader adjoint@test.local', 'outgoing superadmin@test.local',
        'trusted_contact accueil@test.local', 'trusted_contact tresorier@test.local'],
  'l''avis va à la personne remplacée, à celle qui reçoit le rôle, au pasteur principal et aux contacts, une fois par adresse');
select lives_ok(
  $$ select public.cancel_emergency_replacement(
       (select id from demande_sa),
       'Opérateur A', 'Le super admin a retrouvé l''accès à son compte') $$,
  'autorisé : annulée pendant le délai (le super admin a répondu à l''avis)');
select throws_ok(
  $$ select public.confirm_emergency_replacement(
       (select id from demande_sa),
       (select accueil from contacts), 'telephone', 'Opérateur B') $$,
  '23514', null, 'refusé : une demande annulée ne se confirme pas');
select is(
  (select jsonb_array_length(public.emergency_overview((select sh from ids)) -> 'contacts')), 3,
  'autorisé : la clé secrète voit les trois contacts à appeler');
select results_eq(
  $$ select r ->> 'role' || ' ' || (r ->> 'applied_at' is not null)::text || ' ' || (r ->> 'cancelled_at' is not null)::text
     from jsonb_array_elements(public.emergency_overview((select sh from ids)) -> 'requests') r order by r ->> 'role' $$,
  array['principal_pastor true false', 'super_admin false true'],
  'l''état d''urgence montre la demande appliquée et la demande annulée');
select is(
  (select count(*)::int from public.member_roles r join public.memberships m on m.id = r.membership_id
   where m.person_id = (select superadmin from ids) and r.role = 'super_admin' and r.archived_at is null),
  1, 'le super admin garde son rôle');

-- Un contact retiré ne compte plus
select lives_ok(
  $$ select public.archive_trusted_contact(
       (select tresorier from contacts), 'Opérateur A') $$,
  'autorisé : retirer un contact de confiance (archivé)');
select throws_ok(
  $$ select public.request_emergency_replacement((select sh from ids), 'super_admin', (select superadmin from ids),
       (select adjoint from ids), 'Le super admin a perdu son téléphone et ses codes de secours', 'Opérateur A') $$,
  '23514', null, 'refusé : il ne reste qu''un contact autre que les personnes concernées');
reset role;

-- ---------------------------------------------------------------------------
-- 7. L'historique reste
-- ---------------------------------------------------------------------------
select throws_ok($$ delete from public.emergency_replacements $$, '42501', null,
  'refusé : une demande ne s''efface pas, même pour le propriétaire de la base');

select * from finish();
rollback;
