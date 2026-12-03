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
