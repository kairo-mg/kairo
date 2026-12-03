-- Socle de la planche (3 décembre 2026) · Communauté de DÉMONSTRATION, avec les données de la planche v1.6
-- (docs/design/planche-interne-v1.6.html : MEMBERS0, TRIBES0, DEPTS0, EVENTS0, annonces). Toutes les personnes sont
-- FICTIVES : ce sont celles de la planche (« Grâce Koffi », « Paul Kouamé »…), aucune personne réelle.
--
-- Pourquoi une communauté à part (planche.localhost) : comparer l'application à la planche au pixel
-- (pnpm compare:planche) avec exactement le contenu de la planche, SANS toucher aux données des tests existants
-- (vdh.localhost, eglise-test.localhost). Elle reprend le nom, le logo et le thème de Vases d'honneur.
--
-- Ce fichier sème ce que montrent les écrans de l'espace FIDÈLE. Les données propres à l'administration (comptes des
-- responsables, présences de tous, suivi, dons, visites) vont dans seeds/planche-admin.sql (lot V2).
--
-- Les dates : la planche se passe le dimanche 25 octobre 2026. Ici, « aujourd'hui » est le jour du db:reset, et chaque
-- programme garde son écart avec le 25 octobre (Soirée de prière : dans 3 jours, etc.).
--
-- Identifiants (repérables, « 0f1a00 », un préfixe qu'aucun test n'emploie) : 0a0f1a00 communauté, 0c0f1a00 église,
-- ab0f1a00 comptes, ad0f1a00 personnes, ae0f1a00 appartenances, d10f1a00 tribus, df0f1a00 départements, a70f1a00
-- types de cultes, a71f1a00 séries, a72f1a00 cultes, a10f1a00 annonces. L'église a son propre nom court
-- (saint-hyacinthe-planche) : celui de Saint-Hyacinthe reste unique pour les tests.
-- Compte de connexion (par code, Mailpit) : grace-planche@test.local.

-- ---------------------------------------------------------------------------
-- La communauté, son domaine, son église, ses modules (comme Vases d'honneur, sans les anniversaires)
-- ---------------------------------------------------------------------------
insert into kairo.communities (id, slug, name, status, logo_path, primary_color, default_locale, theme, cell_id)
select '0a0f1a00-0000-4000-8000-000000000001', 'planche', 'Vases d''honneur', 'active', c.logo_path, c.primary_color,
       c.default_locale, c.theme, c.cell_id
from kairo.communities c where c.id = '0a000000-0000-4000-8000-000000000001';

insert into kairo.community_domains (community_id, host, is_primary, dns_status) values
  ('0a0f1a00-0000-4000-8000-000000000001', 'planche.localhost', true, 'verified');

insert into kairo.churches (id, community_id, territory_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '0c0f1a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', null, id, 'saint-hyacinthe-planche',
       'Vases d''honneur Saint-Hyacinthe', 'Saint-Hyacinthe', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central';

insert into kairo.community_modules (community_id, module_key, enabled)
select '0a0f1a00-0000-4000-8000-000000000001', cle, cle <> 'birthdays'
from unnest(array['presences', 'pastoral_care', 'donations', 'live', 'announcements', 'agenda', 'birthdays', 'streak']) as cle;

-- ---------------------------------------------------------------------------
-- Tribus (TRIBES0) et départements (DEPTS0, avec leur icône)
-- ---------------------------------------------------------------------------
insert into public.tribes (id, community_id, church_id, name) values
  ('d10f1a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Tribu Est'),
  ('d10f1a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Tribu Ouest'),
  ('d10f1a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Tribu Nord'),
  ('d10f1a00-0000-4000-8000-000000000004', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Tribu Sud'),
  ('d10f1a00-0000-4000-8000-000000000005', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Tribu Centre');

insert into public.departments (id, community_id, church_id, name, icon) values
  ('df0f1a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Louange', 'music'),
  ('df0f1a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Accueil', 'door'),
  ('df0f1a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Enfants', 'smile'),
  ('df0f1a00-0000-4000-8000-000000000004', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Média', 'camera'),
  ('df0f1a00-0000-4000-8000-000000000005', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Intercession', 'heart');

-- ---------------------------------------------------------------------------
-- Les personnes (MEMBERS0), plus les trois responsables de tribu que la planche nomme sans les lister
-- n : numéro ; tribu : 1 Est, 2 Ouest, 3 Nord, 4 Sud, 5 Centre (0 : aucune) ; depts : numéros des départements
-- ---------------------------------------------------------------------------
create temporary table planche_personnes (n int, prenom text, nom text, sexe text, statut public.membership_status,
  tribu int, depts int[]) on commit drop;
insert into planche_personnes values
  ( 1, 'Grâce', 'Koffi', 'female', 'assembly', 1, '{1}'),   ( 2, 'Marc', 'Dossou', 'male', 'member', 1, '{}'),
  ( 3, 'Jean', 'Bamba', 'male', 'member', 1, '{5}'),        ( 4, 'Aïcha', 'Traoré', 'female', 'newcomer', 1, '{}'),
  ( 5, 'Paul', 'Kouamé', 'male', 'member', 1, '{2}'),       ( 6, 'Ruth', 'Mensah', 'female', 'member', 2, '{1}'),
  ( 7, 'Samuel', 'Adjoumani', 'male', 'member', 4, '{2}'),  ( 8, 'David', 'Lefebvre', 'male', 'member', 5, '{4}'),
  ( 9, 'Marthe', 'Bonsu', 'female', 'member', 3, '{5}'),    (10, 'Esther', 'N''Dri', 'female', 'member', 3, '{3}'),
  (11, 'Daniel', 'Roy', 'male', 'newcomer', 2, '{}'),       (12, 'Fatou', 'Diallo', 'female', 'newcomer', 4, '{}'),
  (13, 'Kevin', 'Lafleur', 'male', 'assembly', 2, '{}'),    (14, 'Rose', 'Mensah', 'female', 'member', 3, '{}'),
  (15, 'Sarah', 'Tremblay', 'female', 'member', 5, '{1}'),  (16, 'Josué', 'Kacou', 'male', 'assembly', 1, '{4}'),
  (17, 'Ange', 'Yao', 'male', 'member', 4, '{1}'),          (18, 'Prisca', 'Aka', 'female', 'member', 3, '{3}'),
  (19, 'Olivier', 'Gagnon', 'male', 'assembly', 5, '{}'),   (20, 'Nadia', 'Coulibaly', 'female', 'member', 2, '{2}'),
  (21, 'Noah', 'Koffi', 'male', 'child', 1, '{3}'),         (22, 'Léa', 'Koffi', 'female', 'child', 1, '{3}'),
  (23, 'Ethan', 'Koffi', 'male', 'child', 1, '{}'),         (24, 'Joël', 'Konan', 'male', 'visitor', 0, '{}'),
  (25, 'Mireille', 'Assi', 'female', 'visitor', 0, '{}'),
  (26, 'Isaac', 'Danso', 'male', 'member', 2, '{}'),        (27, 'Rebecca', 'Amoah', 'female', 'member', 3, '{}'),
  (28, 'Hélène', 'Gagné', 'female', 'member', 5, '{}');

-- Le compte de Grâce (connexion par code, comme un fidèle)
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab0f1a00-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'grace-planche@test.local', '', now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab0f1a00-0000-4000-8000-0000000000a1', 'ab0f1a00-0000-4000-8000-000000000001', 'ab0f1a00-0000-4000-8000-000000000001',
  '{"sub": "ab0f1a00-0000-4000-8000-000000000001", "email": "grace-planche@test.local", "email_verified": true}',
  'email', now(), now(), now()
);

insert into public.persons (id, community_id, user_id, first_name, last_name, sex, email)
select ('ad0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid, '0a0f1a00-0000-4000-8000-000000000001',
       case when p.n = 1 then 'ab0f1a00-0000-4000-8000-000000000001'::uuid end, p.prenom, p.nom, p.sexe,
       case when p.n = 1 then 'grace-planche@test.local' end
from planche_personnes p;

-- Grâce : « depuis août 2026 » (planche « Moi »)
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at)
select ('ae0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid, '0a0f1a00-0000-4000-8000-000000000001',
       '0c0f1a00-0000-4000-8000-000000000001', ('ad0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid,
       p.statut, true,
       case when p.n = 1 then timestamptz '2026-08-16 11:00 America/Toronto' else now() - interval '1 year' end
from planche_personnes p;

insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
       ('ae0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid, 'tribe',
       ('d10f1a00-0000-4000-8000-00000000000' || p.tribu)::uuid, 'active'
from planche_personnes p where p.tribu > 0;

insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
       ('ae0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid, 'department',
       ('df0f1a00-0000-4000-8000-00000000000' || d)::uuid, 'active'
from planche_personnes p, unnest(p.depts) as d;

-- Les demandes en attente (planche « requests ») : Aïcha et Daniel à la Louange, Grâce aux Enfants
insert into public.group_members (community_id, church_id, membership_id, group_type, group_id, status) values
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f1a00-0000-4000-8000-000000000004',
   'department', 'df0f1a00-0000-4000-8000-000000000001', 'pending'),
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f1a00-0000-4000-8000-00000000000b',
   'department', 'df0f1a00-0000-4000-8000-000000000001', 'pending'),
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f1a00-0000-4000-8000-000000000001',
   'department', 'df0f1a00-0000-4000-8000-000000000003', 'pending');

-- Les responsables (« Paul K. », « Ruth M. »…) : tribu, puis département
insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
       ('ae0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(r.n), 2, '0'))::uuid, r.role::public.app_role, r.portee,
       r.groupe::uuid, false
from (values
  ( 5, 'tribe_leader', 'tribe', 'd10f1a00-0000-4000-8000-000000000001'),
  (26, 'tribe_leader', 'tribe', 'd10f1a00-0000-4000-8000-000000000002'),
  (27, 'tribe_leader', 'tribe', 'd10f1a00-0000-4000-8000-000000000003'),
  ( 7, 'tribe_leader', 'tribe', 'd10f1a00-0000-4000-8000-000000000004'),
  (28, 'tribe_leader', 'tribe', 'd10f1a00-0000-4000-8000-000000000005'),
  ( 6, 'dept_leader', 'department', 'df0f1a00-0000-4000-8000-000000000001'),
  ( 7, 'dept_leader', 'department', 'df0f1a00-0000-4000-8000-000000000002'),
  (10, 'dept_leader', 'department', 'df0f1a00-0000-4000-8000-000000000003'),
  ( 8, 'dept_leader', 'department', 'df0f1a00-0000-4000-8000-000000000004'),
  ( 9, 'dept_leader', 'department', 'df0f1a00-0000-4000-8000-000000000005')
) as r (n, role, portee, groupe);

-- Le groupe WhatsApp de la Tribu Est (lien fictif)
insert into public.tribe_links (community_id, church_id, tribe_id, whatsapp_url) values
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'd10f1a00-0000-4000-8000-000000000001',
   'https://chat.whatsapp.com/PlancheTribuEst2026');

-- ---------------------------------------------------------------------------
-- Les programmes (EVENTS0), à leur écart du 25 octobre ; et les onze dimanches passés de Grâce (« Mes derniers
-- cultes » : présente, présente, absente, présente ; avant : toujours présente). La « Formation des responsables » n'est pas reprise : notre
-- agenda n'a pas de public « responsables ».
-- ---------------------------------------------------------------------------
insert into public.service_types (id, community_id, church_id, name) values
  ('a70f1a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Culte'),
  ('a70f1a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Prière'),
  ('a70f1a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'Rencontre');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location) values
  ('a71f1a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'a70f1a00-0000-4000-8000-000000000001', 'Culte de célébration', (now() at time zone 'America/Toronto')::date + time '10:00',
   120, 'church', 'Salle principale'),
  ('a71f1a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'a70f1a00-0000-4000-8000-000000000002', 'Soirée de prière', (now() at time zone 'America/Toronto')::date + time '19:00',
   120, 'church', 'Salle principale'),
  ('a71f1a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'a70f1a00-0000-4000-8000-000000000003', 'Rencontre', (now() at time zone 'America/Toronto')::date + time '18:00',
   120, 'church', 'Salle principale');

create temporary table planche_programmes (n int, titre text, ecart int, debut time, fin time, lieu text, serie int,
  public_vise text, groupe text) on commit drop;
insert into planche_programmes values
  ( 1, 'Culte de célébration', 0, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  ( 2, 'Soirée de prière', 3, '19:00', '21:00', 'Salle principale', 2, 'church', null),
  ( 3, 'Répétition Louange', 4, '19:00', '21:00', 'Salle principale', 3, 'department', 'df0f1a00-0000-4000-8000-000000000001'),
  ( 4, 'Rencontre de tribu', 6, '18:00', '20:00', 'Chez la famille Kouassi', 3, 'tribe', 'd10f1a00-0000-4000-8000-000000000001'),
  ( 5, 'Culte et repas communautaire', 7, '10:00', '13:00', 'Salle principale', 1, 'church', null),
  ( 6, 'Soirée de prière', 10, '19:00', '21:00', 'Salle principale', 2, 'church', null),
  ( 7, 'Répétition Louange', 11, '19:00', '21:00', 'Salle principale', 3, 'department', 'df0f1a00-0000-4000-8000-000000000001'),
  ( 8, 'Culte de célébration', 14, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (10, 'Culte de célébration', 21, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (11, 'Rencontre de tribu', 27, '18:00', '20:00', 'À confirmer', 3, 'tribe', 'd10f1a00-0000-4000-8000-000000000001'),
  (12, 'Culte de célébration', 28, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (13, 'Culte d''action de grâce', 35, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (14, 'Veillée de Noël', 60, '19:00', '21:30', 'Salle principale', 1, 'church', null),
  (15, 'Culte de fin d''année', 67, '20:00', '23:30', 'Salle principale', 1, 'church', null),
  -- Les onze dimanches passés (« Moi » : les 12 dernières semaines ; « Mes derniers cultes » : les quatre derniers)
  (81, 'Culte de célébration', -77, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (82, 'Culte de célébration', -70, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (83, 'Culte de célébration', -63, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (84, 'Culte de célébration', -56, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (85, 'Culte de célébration', -49, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (86, 'Culte de célébration', -42, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (87, 'Culte de célébration', -35, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (91, 'Culte de célébration', -28, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (92, 'Culte de célébration', -21, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (93, 'Culte de célébration', -14, '10:00', '12:00', 'Salle principale', 1, 'church', null),
  (94, 'Culte de célébration', -7, '10:00', '12:00', 'Salle principale', 1, 'church', null);

-- Le culte du jour a commencé il y a 6 minutes (la planche est à 10 h 06 : l'accueil montre alors le programme suivant)
update planche_programmes set debut = (now() at time zone 'America/Toronto')::time - interval '6 minutes',
                              fin = (now() at time zone 'America/Toronto')::time + interval '114 minutes'
where n = 1 and (now() at time zone 'America/Toronto')::time between time '00:10' and time '22:00';

insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, audience_id, location)
select ('a72f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid, '0a0f1a00-0000-4000-8000-000000000001',
       '0c0f1a00-0000-4000-8000-000000000001', ('a71f1a00-0000-4000-8000-00000000000' || p.serie)::uuid,
       ('a70f1a00-0000-4000-8000-00000000000' || p.serie)::uuid, p.titre,
       (((now() at time zone 'America/Toronto')::date + p.ecart) + p.debut) at time zone 'America/Toronto',
       (((now() at time zone 'America/Toronto')::date + p.ecart) + p.fin) at time zone 'America/Toronto',
       (((now() at time zone 'America/Toronto')::date + p.ecart) + p.debut) at time zone 'America/Toronto',
       p.public_vise, p.groupe::uuid, p.lieu
from planche_programmes p;

-- Les séries de démonstration sont archivées une fois leurs cultes créés : la tâche qui prépare les cultes à venir
-- (generate_service_occurrences) les laisse de côté, et les cultes ci-dessus restent tels quels
update public.service_schedules set archived_at = now() where church_id = '0c0f1a00-0000-4000-8000-000000000001';

insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
       ('a72f1a00-0000-4000-8000-0000000000' || s)::uuid, 'ad0f1a00-0000-4000-8000-000000000001', 'manual', false
from unnest(array['51', '52', '53', '54', '55', '56', '57', '5b', '5c', '5e']) as s;

-- « Moi » : six versets gardés, et le parcours d'intégration demandé pour devenir membre (la « Prochaine étape »)
insert into public.saved_items (community_id, church_id, person_id, kind, verse_locale, verse_day)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
       'ad0f1a00-0000-4000-8000-000000000001', 'verse', 'fr', d
from generate_series(1, 6) as d;
update public.church_settings set membership_requirements = '["integration"]'::jsonb
where church_id = '0c0f1a00-0000-4000-8000-000000000001';

-- ---------------------------------------------------------------------------
-- Les annonces (planche « annonces ») : Grâce reçoit celles de l'église et de sa tribu, pas celle du Média
-- ---------------------------------------------------------------------------
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status,
                             sent_at, show_on_home) values
  ('a10f1a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f1a00-0000-4000-8000-000000000005', 'Repas communautaire après le culte', 'Apportez un plat à partager.',
   '{"cible": {"type": "church"}}', array['app'], 'sent', now() - interval '2 hours', true),
  ('a10f1a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f1a00-0000-4000-8000-000000000005', 'Rencontre de tribu chez la famille Kouassi',
   'Nous parlerons du projet de Noël.',
   '{"cible": {"type": "tribe", "id": "d10f1a00-0000-4000-8000-000000000001"}}', array['app'], 'sent',
   now() - interval '3 hours', true),
  ('a10f1a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f1a00-0000-4000-8000-000000000008', 'Nouveaux micros sans fil', 'Formation rapide jeudi avant la répétition.',
   '{"cible": {"type": "department", "id": "df0f1a00-0000-4000-8000-000000000004"}}', array['app'], 'sent',
   now() - interval '4 hours', true);
insert into public.message_recipients (community_id, church_id, message_id, person_id) values
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'a10f1a00-0000-4000-8000-000000000001',
   'ad0f1a00-0000-4000-8000-000000000001'),
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'a10f1a00-0000-4000-8000-000000000002',
   'ad0f1a00-0000-4000-8000-000000000001');
-- La cloche de l'accueil a quelque chose de nouveau (le point rouge de la planche)
insert into public.notifications (community_id, church_id, person_id, kind, message_id) values
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ad0f1a00-0000-4000-8000-000000000001',
   'message', 'a10f1a00-0000-4000-8000-000000000001');

-- « Direct » : les quatre pages de diffusion de la planche (liens fictifs, domaine réservé example.org)
insert into public.live_platforms (community_id, church_id, name, url, position)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', n, 'https://example.org/' || lower(n), p
from (values ('Facebook', 1), ('YouTube', 2), ('TikTok', 3), ('Instagram', 4)) as v(n, p);
