-- V06-06, V06-07 · Le compteur de destinataires, l'envoi (liste figée, sans doublon) et la file des courriels.
-- Des personnes fictives, créées dans la transaction, pour le critère d'acceptation de la fiche 0.6.0 : « un message aux
-- femmes de l'assemblée de 18 à 35 ans affiche le bon compteur, et exactement ces personnes le reçoivent ».
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(33);

-- Une session active par compte (my_session_is_active), comme messages_notifications_consent.test.sql
create temporary table lot21_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on lot21_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from lot21_sessions;
create function tests.lot21_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.lot21_sessions where email = p_email)))::text, true);
end;
$$;

-- Les personnes du scénario (Saint-Hyacinthe), toutes fictives
--   01 femme, 20 ans, assemblée, courriel et consentement : RETENUE, courriel en file
--   02 femme, 35 ans, assemblée, sans courriel            : RETENUE, pas de courriel
--   03 femme, 36 ans, assemblée                            : trop âgée
--   04 femme, 17 ans, assemblée                            : mineure
--   05 homme, 25 ans, assemblée                            : sexe
--   06 femme, 25 ans, membre                               : statut
--   07 femme, assemblée, date de naissance inconnue        : âge inconnu
--   08 femme, 25 ans, assemblée, appartenance archivée     : archivée
--   09 femme, « 20 ans » par erreur, statut enfant         : un filtre d'adultes n'atteint jamais un enfant
insert into public.persons (id, community_id, first_name, last_name, sex, birth_date, email)
select ('a2100000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       'Personne ' || n, 'Fictive', sexe, naissance, courriel
from (values
  ('1', 'female', current_date - interval '20 years', 'lot21-un@test.local'),
  ('2', 'female', current_date - interval '35 years 100 days', null),
  ('3', 'female', current_date - interval '36 years 10 days', null),
  ('4', 'female', current_date - interval '17 years', null),
  ('5', 'male', current_date - interval '25 years', null),
  ('6', 'female', current_date - interval '25 years', null),
  ('7', 'female', null, null),
  ('8', 'female', current_date - interval '25 years', null),
  ('9', 'female', current_date - interval '20 years', null)
) as v (n, sexe, naissance, courriel);
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, email_announcements)
select ('a2200000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001',
       '0c000000-0000-4000-8000-000000000001', ('a2100000-0000-4000-8000-00000000000' || n)::uuid,
       statut::public.membership_status, true, n = '1'
from (values ('1', 'assembly'), ('2', 'assembly'), ('3', 'assembly'), ('4', 'assembly'), ('5', 'assembly'),
             ('6', 'member'), ('7', 'assembly'), ('8', 'assembly'), ('9', 'child')) as v (n, statut);
update public.memberships set archived_at = now() where id = 'a2200000-0000-4000-8000-000000000008';

create temporary table lot21_cible as select
  '{"cible": {"type": "church"}, "statuts": ["assembly"], "sexe": "female", "age": {"min": 18, "max": 35}}'::jsonb as femmes,
  '{"cible": {"type": "church"}, "sexe": "female", "age": {"min": 18, "max": 35}}'::jsonb as adultes;
grant select on lot21_cible to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Le compteur (V06-06) : la même fonction que l'envoi
-- ---------------------------------------------------------------------------
select tests.lot21_login('pasteur@test.local');
select results_eq(
  $$ select total, by_app, by_email from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
       (select femmes from lot21_cible)) $$,
  $$ values (2, 0, 1) $$, '« femmes de l''assemblée de 18 à 35 ans » : 2 personnes, dont 1 par courriel');
select is((select total from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  (select adultes from lot21_cible))), 3, 'femmes de 18 à 35 ans, tous statuts : 3 (jamais l''enfant mal daté)');
select is((select total from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}, "age": {"max": 17}}')), 2,
  'un filtre d''enfants retient l''enfant du foyer fictif et la mineure');
select is((select total from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000001"}}')), 2, 'Tribu 1 : ses deux membres actifs');
select ok((select total from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "leaders"}}')) >= 5, 'les responsables : pasteurs, super admin, responsables de groupe');
select tests.clear_authentication();
select ok(not exists (select 1 from private.message_audience('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "leaders"}}') a where a.person_id = 'ad000000-0000-4000-8000-000000000009'),
  '... et jamais un fidèle sans rôle');
select tests.lot21_login('pasteur@test.local');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}, "requete": "x"}') $$, '23514', null, 'une audience avec un champ inconnu : refusée');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-0000000000ff"}}') $$, '23514', null,
  'une tribu qui n''est pas dans cette église : refusée');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}, "age": {"min": 40, "max": 18}}') $$, '23514', null, 'un âge à l''envers : refusé');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 2. Qui peut écrire à qui (décision 13 : un responsable n'écrit qu'à son groupe)
-- ---------------------------------------------------------------------------
select tests.lot21_login('tribu@test.local');
select is((select total from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000001"}}')), 2, 'le responsable de tribu : sa tribu');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000002"}}') $$, '42501', null,
  '... pas une autre tribu');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}}') $$, '42501', null, '... ni toute l''église');
select tests.clear_authentication();

select tests.lot21_login('departement@test.local');
select lives_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "department", "id": "df000000-0000-4000-8000-000000000001"}}') $$,
  'le responsable de département : son département');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "department", "id": "df000000-0000-4000-8000-000000000002"}}') $$, '42501', null,
  '... pas un autre département');
select tests.clear_authentication();

select tests.lot21_login('tribu@test.local', 'aal1');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000001"}}') $$, '42501', null,
  'sans double authentification : refusé');
select tests.clear_authentication();

select tests.lot21_login('accueil@test.local');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}}') $$, '42501', null, 'l''accueil n''envoie pas de message');
select tests.clear_authentication();
select tests.lot21_login('fidele@test.local', 'aal1');
select throws_ok($$ select public.send_message(gen_random_uuid(), '0c000000-0000-4000-8000-000000000001', 'T', 'B',
  '{"cible": {"type": "church"}}', false) $$, '42501', null, 'un fidèle n''envoie pas de message');
select tests.clear_authentication();
select tests.lot21_login('superadmin-test@test.local');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}}') $$, '42501', null, 'le super admin d''une autre communauté : refusé');
select tests.clear_authentication();

-- Module « Annonces » désactivé (règle 11) : même le pasteur ne peut plus envoyer
update kairo.community_modules set enabled = false
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'announcements';
select tests.lot21_login('pasteur@test.local');
select throws_ok($$ select * from public.message_audience_count('0c000000-0000-4000-8000-000000000001',
  '{"cible": {"type": "church"}}') $$, '42501', null, 'module « Annonces » inactif : refusé');
select tests.clear_authentication();
update kairo.community_modules set enabled = true
where community_id = '0a000000-0000-4000-8000-000000000001' and module_key = 'announcements';

-- ---------------------------------------------------------------------------
-- 3. L'envoi (V06-07) : liste figée, notifications, file des courriels, sans doublon
-- ---------------------------------------------------------------------------
select tests.lot21_login('pasteur@test.local');
select is(public.send_message('a2300000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
  '  Rencontre des femmes (fictif) ', 'Samedi à 10 h. Message de test, fictif.', (select femmes from lot21_cible), true),
  2, 'l''envoi retourne le nombre de destinataires, le même que le compteur');
select is(public.send_message('a2300000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001',
  'Rencontre des femmes (fictif)', 'Samedi à 10 h. Message de test, fictif.', (select femmes from lot21_cible), true),
  2, 'rejouer l''envoi : même réponse...');
select tests.clear_authentication();

select results_eq($$ select person_id, email_status from public.message_recipients
  where message_id = 'a2300000-0000-4000-8000-000000000001' order by person_id $$,
  $$ values ('a2100000-0000-4000-8000-000000000001'::uuid, 'pending'::text),
            ('a2100000-0000-4000-8000-000000000002'::uuid, 'skipped'::text) $$,
  '... exactement ces personnes, et un courriel seulement pour celle qui l''accepte');
select is((select count(*)::int from public.notifications where message_id = 'a2300000-0000-4000-8000-000000000001'), 2,
  '... une notification chacune, aucun doublon');
select results_eq($$ select title, status, show_on_home, channels from public.messages
  where id = 'a2300000-0000-4000-8000-000000000001' $$,
  $$ values ('Rencontre des femmes (fictif)'::text, 'sent'::text, true, array['app', 'email']) $$,
  'le message est enregistré envoyé, titre nettoyé, canaux application et courriel');

-- La liste est FIGÉE : une personne qui entre dans le public après l'envoi ne le reçoit pas
update public.memberships set status = 'assembly' where id = 'a2200000-0000-4000-8000-000000000006';
select is((select count(*)::int from public.message_recipients where message_id = 'a2300000-0000-4000-8000-000000000001'), 2,
  'la liste reste figée quand le groupe change');

select tests.lot21_login('adjoint@test.local');
select throws_ok($$ select public.send_message('a2300000-0000-4000-8000-000000000001',
  '0c000000-0000-4000-8000-000000000001', 'Autre', 'Autre', '{"cible": {"type": "church"}}', false) $$,
  '23505', null, 'un autre auteur ne peut pas réutiliser l''identifiant d''un message');
select tests.clear_authentication();

select tests.lot21_login('pasteur@test.local');
select results_eq($$ select recipients, emails_pending, emails_sent from public.my_sent_messages('0c000000-0000-4000-8000-000000000001')
  where id = 'a2300000-0000-4000-8000-000000000001' $$, $$ values (2, 1, 0) $$,
  'l''auteur voit l''état des envois de son message');
select tests.clear_authentication();
select tests.lot21_login('adjoint@test.local');
select is((select count(*)::int from public.my_sent_messages('0c000000-0000-4000-8000-000000000001')), 0,
  'un autre pasteur ne voit pas les envois des autres');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. La file des courriels : la clé secrète seulement, par lots, consentement relu
-- ---------------------------------------------------------------------------
select is(has_function_privilege('authenticated', 'public.claim_message_emails(uuid, integer)', 'execute'), false,
  'un compte connecté ne prend pas de lot dans la file');

set local role service_role;
create temporary table lot21_lot as
  select * from public.claim_message_emails('a2300000-0000-4000-8000-000000000001', 50);
select results_eq($$ select email, unsubscribe_token like 'a2200000-0000-4000-8000-000000000001.%' from lot21_lot $$,
  $$ values ('lot21-un@test.local'::text, true) $$, 'le lot : l''adresse et le lien de désabonnement de SON appartenance');
select is((select count(*)::int from public.claim_message_emails('a2300000-0000-4000-8000-000000000001', 50)), 0,
  'un courriel déjà pris ne l''est pas deux fois');
select public.finish_message_emails((select array_agg(recipient_id) from lot21_lot), '{}');
reset role;
select is((select email_status from public.message_recipients where id = (select recipient_id from lot21_lot)), 'sent',
  'le courriel parti est noté');

-- Désabonnée entre l'envoi et le passage de la file : le courriel ne part pas (LCAP)
select tests.lot21_login('pasteur@test.local');
select public.send_message('a2300000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-000000000001',
  'Deuxième message (fictif)', 'Message de test, fictif.', (select femmes from lot21_cible), false);
select tests.clear_authentication();
update public.memberships set email_announcements = false where id = 'a2200000-0000-4000-8000-000000000001';
set local role service_role;
select is((select count(*)::int from public.claim_message_emails('a2300000-0000-4000-8000-000000000002', 50)), 0,
  'consentement retiré avant le passage de la file : aucun courriel');
reset role;

select * from finish();
rollback;
