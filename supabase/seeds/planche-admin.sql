-- Lot V2 (3 décembre 2026) · Les données de l'ADMINISTRATION de la communauté de démonstration planche.localhost
-- (docs/design/planche-interne-v1.6.html), chargées après seeds/planche-fidele.sql. Toutes les personnes sont FICTIVES :
-- ce sont celles de la planche. Identifiants propres (préfixe « 0f2a00 ») : aucun test existant ne les emploie.
--
-- Compte d'administration de démonstration (pnpm compare:planche, connexion « admin ») : admin-planche@test.local,
-- « Pasteur principal » (initiales PP, comme la planche), super admin et pasteur principal de l'église de
-- démonstration ; mot de passe et facteur TOTP de test, comme les comptes de seed.sql.

-- ---------------------------------------------------------------------------
-- Le compte « Pasteur principal »
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab0f2a00-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
  'admin-planche@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab0f2a00-0000-4000-8000-0000000000a1', 'ab0f2a00-0000-4000-8000-000000000001', 'ab0f2a00-0000-4000-8000-000000000001',
  '{"sub": "ab0f2a00-0000-4000-8000-000000000001", "email": "admin-planche@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab0f2a00-0000-4000-8000-0000000000b1', 'ab0f2a00-0000-4000-8000-000000000001',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');

insert into public.persons (id, community_id, user_id, first_name, last_name, email) values
  ('ad0f2a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', 'ab0f2a00-0000-4000-8000-000000000001',
   'Pasteur', 'principal', 'admin-planche@test.local');
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at) values
  ('ae0f2a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f2a00-0000-4000-8000-000000000001', 'member', true, now() - interval '5 years');
insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead) values
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f2a00-0000-4000-8000-000000000001',
   'super_admin', 'church', null, false),
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f2a00-0000-4000-8000-000000000001',
   'pastor', 'church', null, true);

-- ---------------------------------------------------------------------------
-- Les dimanches : douze, du 9 août au 25 octobre de la planche (k = semaines avant « aujourd'hui »), tous créés par
-- planche-fidele.sql (k = 0 : a72f1a00…01 ; k = 1 à 4 : …5e, …5d, …5c, …5b ; k = 5 à 11 : …57 à …51).
-- ---------------------------------------------------------------------------
-- Le culte du dimanche k
create temporary table planche_dimanches (k int primary key, service uuid) on commit drop;
insert into planche_dimanches values
  (0, 'a72f1a00-0000-4000-8000-000000000001'), (1, 'a72f1a00-0000-4000-8000-00000000005e'),
  (2, 'a72f1a00-0000-4000-8000-00000000005d'), (3, 'a72f1a00-0000-4000-8000-00000000005c'),
  (4, 'a72f1a00-0000-4000-8000-00000000005b');
insert into planche_dimanches
select k, ('a72f1a00-0000-4000-8000-0000000000' || to_hex(92 - k))::uuid from generate_series(5, 11) as k;

-- ---------------------------------------------------------------------------
-- Les présences (MEMBERS0 : present, last). Règle, la MÊME que la planche (fonction attendsK) : chacun vient chaque
-- dimanche depuis son arrivée (premier) jusqu'à sa dernière présence (dernier). Grâce : planche-fidele.sql (tous les
-- dimanches sauf le 25 et le 11 octobre). Joël n'est venu que le 25 octobre, Mireille que le 6 septembre (k = 7).
-- ---------------------------------------------------------------------------
create temporary table planche_presences (n int, premier int, dernier int) on commit drop;
insert into planche_presences values
  -- n, arrivée (k le plus ancien), dernière présence (k le plus récent)
  ( 2, 11, 2), ( 3, 11, 3), ( 4, 0, 0), ( 5, 11, 0), ( 6, 11, 0), ( 7, 11, 0), ( 8, 11, 0), ( 9, 11, 0),
  (10, 11, 0), (11, 1, 0), (12, 2, 0), (13, 11, 0), (14, 11, 0), (15, 11, 0), (16, 11, 1), (17, 11, 0),
  (18, 11, 0), (19, 11, 0), (20, 11, 0), (21, 11, 1), (22, 11, 1), (23, 11, 1), (24, 0, 0), (25, 7, 7),
  (26, 11, 0), (27, 11, 0), (28, 11, 0);
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor, recorded_at)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', d.service,
       ('ad0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid,
       -- Jamais « qr_screen » : un test (registration_attendance) compte toutes ces présences de la base
       case when p.n % 2 = 0 then 'manual' else 'member_card' end,
       p.n in (24, 25), s.starts_at + make_interval(mins => 2 + (p.n * 3) % 50)
from planche_presences p
join planche_dimanches d on d.k between p.dernier and p.premier
join public.services s on s.id = d.service;
-- Les nouveaux venus sont arrivés le jour de leur première présence (Aïcha le 25 oct., Daniel le 18, Fatou le 11)
update public.memberships m set joined_at = s.starts_at
from planche_presences p, planche_dimanches d, public.services s
where m.id = ('ae0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(p.n), 2, '0'))::uuid
  and p.n in (4, 11, 12) and d.k = p.premier and s.id = d.service;

-- ---------------------------------------------------------------------------
-- Le foyer Koffi : Grâce et ses trois enfants (planche « fiche », « presence »)
-- ---------------------------------------------------------------------------
insert into public.households (id, community_id, church_id, responsible_person_id) values
  ('a40f2a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f1a00-0000-4000-8000-000000000001');
insert into public.household_members (community_id, church_id, household_id, person_id, relation, parental_consent_at)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'a40f2a00-0000-4000-8000-000000000001',
       ('ad0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(n), 2, '0'))::uuid,
       case when n = 1 then 'responsible' else 'child' end, case when n = 1 then null else now() end
from unnest(array[1, 21, 22, 23]) as n;

-- ---------------------------------------------------------------------------
-- Le suivi pastoral (planche « suivi ») : alertes d'absence ouvertes, au pasteur principal ; la visite chez Jean
-- (Paul K., 20 oct.) et l'appel à Kevin ; Aïcha, nouvelle venue, est « à accueillir » (moins de 30 jours)
-- ---------------------------------------------------------------------------
insert into public.absence_alerts (community_id, church_id, membership_id, for_person_id, weeks_absent, created_for_date)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
       ('ae0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(a.n), 2, '0'))::uuid, 'ad0f2a00-0000-4000-8000-000000000001',
       a.semaines, (now() at time zone 'America/Toronto')::date - a.ordre
from (values (2, 2, 6), (3, 3, 5), (14, 2, 4), (13, 2, 3), (19, 2, 2)) as a (n, semaines, ordre);
insert into public.pastoral_visits (community_id, church_id, membership_id, author_person_id, kind, happened_on, summary,
                                    follow_up)
values
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f1a00-0000-4000-8000-000000000003',
   'ad0f1a00-0000-4000-8000-000000000005', 'visit', (now() at time zone 'America/Toronto')::date - 5,
   'Visite à domicile. Période difficile au travail ; prière ensemble.', 'Prévoir un appel dans deux semaines.'),
  ('0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', 'ae0f1a00-0000-4000-8000-00000000000d',
   'ad0f2a00-0000-4000-8000-000000000001', 'call', (now() at time zone 'America/Toronto')::date - 1,
   'Appel : tout va bien, il revient dimanche.', '');

-- ---------------------------------------------------------------------------
-- Les dons (planche « dons ») : catégories, modes de paiement, et les six saisies du registre, en cents ; saisies par
-- le trésorier fictif « R. Kouadio » et par « A. Mensah »
-- ---------------------------------------------------------------------------
insert into public.persons (id, community_id, first_name, last_name) values
  ('ad0f2a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', 'R.', 'Kouadio'),
  ('ad0f2a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', 'A.', 'Mensah');
insert into public.memberships (id, community_id, church_id, person_id, status) values
  ('ae0f2a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f2a00-0000-4000-8000-000000000002', 'member'),
  ('ae0f2a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f2a00-0000-4000-8000-000000000003', 'member');
insert into public.member_roles (community_id, church_id, membership_id, role, scope_type, scope_id, is_lead)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', m, 'treasurer', 'church', null, false
from unnest(array['ae0f2a00-0000-4000-8000-000000000002', 'ae0f2a00-0000-4000-8000-000000000003']::uuid[]) as m;

insert into public.donation_categories (id, community_id, church_id, name, position)
select ('dc0f2a00-0000-4000-8000-00000000000' || i)::uuid, '0a0f1a00-0000-4000-8000-000000000001',
       '0c0f1a00-0000-4000-8000-000000000001', nom, i
from unnest(array['Dîme', 'Offrande', 'Mission', 'Construction']) with ordinality as c (nom, i);
insert into public.payment_methods (id, community_id, church_id, name, position)
select ('d90f2a00-0000-4000-8000-00000000000' || i)::uuid, '0a0f1a00-0000-4000-8000-000000000001',
       '0c0f1a00-0000-4000-8000-000000000001', nom, i
from unnest(array['Espèces', 'Interac', 'Chèque']) with ordinality as c (nom, i);

-- date : jours avant « aujourd'hui » ; quête : rattachée au culte de ce dimanche ; donateur : numéro de la personne
insert into public.donations (community_id, church_id, service_id, category_id, payment_method_id, amount_cents, currency,
                              donated_on, person_id, recorded_by)
select '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001', d.service,
       ('dc0f2a00-0000-4000-8000-00000000000' || x.cat)::uuid, ('d90f2a00-0000-4000-8000-00000000000' || x.mode)::uuid,
       x.cents, 'CAD', (now() at time zone 'America/Toronto')::date - x.jours,
       case when x.donateur is null then null
            else ('ad0f1a00-0000-4000-8000-0000000000' || lpad(to_hex(x.donateur), 2, '0'))::uuid end,
       ('ad0f2a00-0000-4000-8000-00000000000' || x.saisie)::uuid
from (values
  (0, 2, 1, 124000, null::int, 2, 0),    -- Offrande, quête du culte, espèces, R. Kouadio
  (0, 1, 1, 218000, null, 2, 0),         -- Dîme, quête du culte
  (1, 1, 2, 15000, 1, 2, null),          -- Dîme, Grâce Koffi, Interac, la veille
  (4, 3, 3, 20000, 3, 3, null),          -- Mission, Jean Bamba, chèque, A. Mensah
  (7, 2, 1, 109000, null, 2, 1),         -- Offrande, quête du culte du 18
  (7, 4, 1, 66000, null, 3, 1)           -- Construction, quête du culte du 18, A. Mensah
) as x (jours, cat, mode, cents, donateur, saisie, dimanche)
left join planche_dimanches d on d.k = x.dimanche;

-- ---------------------------------------------------------------------------
-- « Messages envoyés » (planche « annonces ») : l'écran montre les messages de la personne connectée. Les trois
-- annonces de la planche, envoyées par le « Pasteur principal » ; sans destinataire (celles que reçoit Grâce sont dans
-- planche-fidele.sql : l'espace fidèle ne change pas)
-- ---------------------------------------------------------------------------
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status, sent_at)
values
  ('a10f2a00-0000-4000-8000-000000000001', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f2a00-0000-4000-8000-000000000001', 'Repas communautaire après le culte', 'Apportez un plat à partager.',
   '{"cible": {"type": "church"}}', array['app'], 'sent', now() - interval '2 hours'),
  ('a10f2a00-0000-4000-8000-000000000002', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f2a00-0000-4000-8000-000000000001', 'Rencontre de tribu chez la famille Kouassi', 'Nous parlerons du projet de Noël.',
   '{"cible": {"type": "tribe", "id": "d10f1a00-0000-4000-8000-000000000001"}}', array['app'], 'sent',
   now() - interval '3 hours'),
  ('a10f2a00-0000-4000-8000-000000000003', '0a0f1a00-0000-4000-8000-000000000001', '0c0f1a00-0000-4000-8000-000000000001',
   'ad0f2a00-0000-4000-8000-000000000001', 'Nouveaux micros sans fil', 'Formation rapide jeudi avant la répétition.',
   '{"cible": {"type": "department", "id": "df0f1a00-0000-4000-8000-000000000004"}}', array['app'], 'sent',
   now() - interval '4 hours');

-- ---------------------------------------------------------------------------
-- Le registre des dons de la planche est celui du trésorier « R. Kouadio » : son compte de connexion
-- (tresorier-planche@test.local, mot de passe et TOTP de test ; ecrans.json, écran « dons »)
-- ---------------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'ab0f2a00-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
  'tresorier-planche@test.local', extensions.crypt('mot-de-passe-de-test-local', extensions.gen_salt('bf')), now(),
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', ''
);
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  'ab0f2a00-0000-4000-8000-0000000000a2', 'ab0f2a00-0000-4000-8000-000000000002', 'ab0f2a00-0000-4000-8000-000000000002',
  '{"sub": "ab0f2a00-0000-4000-8000-000000000002", "email": "tresorier-planche@test.local", "email_verified": true}',
  'email', now(), now(), now()
);
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values ('ab0f2a00-0000-4000-8000-0000000000b2', 'ab0f2a00-0000-4000-8000-000000000002',
        'Kaïro (test)', 'totp', 'verified', now(), now(), 'KAIROTESTLOCALKAIROTESTLOCALKAIR');
update public.persons set user_id = 'ab0f2a00-0000-4000-8000-000000000002', email = 'tresorier-planche@test.local'
where id = 'ad0f2a00-0000-4000-8000-000000000002';
