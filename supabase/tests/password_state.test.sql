-- Correctif du 24 déc. 2026 · L'état du mot de passe (my_password_state). Supabase Auth donne un mot de passe aléatoire
-- à un compte créé sans mot de passe (invitation personnelle d'un fidèle, demande du QR imprimé validée) : ce n'est pas
-- un mot de passe « choisi ». « Choisi » = la marque mot_de_passe_provisoire à false, ou, pour un compte ancien sans
-- marque, une invitation d'administration utilisée. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(7);

-- Des comptes fictifs, chacun avec une empreinte (comme Supabase Auth en pose toujours une)
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data)
select '00000000-0000-0000-0000-000000000000', c.id, 'authenticated', 'authenticated', c.email,
  extensions.crypt('aleatoire ' || c.email, extensions.gen_salt('bf')), c.meta::jsonb
from (values
  ('ab240000-0000-4000-8000-000000000001'::uuid, 'ps-invite-fidele@test.local', '{"provider": "email"}'),
  ('ab240000-0000-4000-8000-000000000002'::uuid, 'ps-provisoire@test.local', '{"provider": "email", "mot_de_passe_provisoire": true}'),
  ('ab240000-0000-4000-8000-000000000003'::uuid, 'ps-choisi@test.local', '{"provider": "email", "mot_de_passe_provisoire": false}'),
  ('ab240000-0000-4000-8000-000000000004'::uuid, 'ps-admin-ancien@test.local', '{"provider": "email"}'),
  ('ab240000-0000-4000-8000-000000000005'::uuid, 'ps-invitation-non-utilisee@test.local', '{"provider": "email"}')
) as c(id, email, meta);

insert into public.invitations (community_id, church_id, email, first_name, last_name, role, token_hash, expires_at, used_at)
values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ps-admin-ancien@test.local',
   'Admin', 'Ancien', 'welcome', encode(sha256('ps-admin-ancien'), 'hex'), now() + interval '1 hour', now()),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'ps-invitation-non-utilisee@test.local',
   'Pas', 'Encore', 'media', encode(sha256('ps-invitation-non-utilisee'), 'hex'), now() + interval '1 hour', null);

create function pg_temp.etat(p_email text) returns text language plpgsql as $$
declare v text;
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, 'aal1');
  v := public.my_password_state();
  perform tests.clear_authentication();
  return v;
end;
$$;

select is(pg_temp.etat('ps-invite-fidele@test.local'), 'aucun',
  'compte créé sans mot de passe, sans marque (invitation d''un fidèle, demande validée) : aucun, malgré l''empreinte');
select is(pg_temp.etat('ps-provisoire@test.local'), 'aucun', 'marque provisoire : aucun');
select is(pg_temp.etat('ps-choisi@test.local'), 'choisi', 'marque à false (choisi dans Réglages) : choisi');
select is(pg_temp.etat('ps-admin-ancien@test.local'), 'choisi',
  'compte ancien sans marque, invitation d''administration utilisée : choisi (l''ancien reste exigé)');
select is(pg_temp.etat('ps-invitation-non-utilisee@test.local'), 'aucun',
  'une invitation d''administration pas encore utilisée ne compte pas');

update auth.users set encrypted_password = '' where id = 'ab240000-0000-4000-8000-000000000003';
select is(pg_temp.etat('ps-choisi@test.local'), 'aucun', 'aucune empreinte : aucun');

select ok(not has_function_privilege('anon', 'public.my_password_state()', 'execute')
  and has_function_privilege('authenticated', 'public.my_password_state()', 'execute'),
  'my_password_state : la personne connectée seulement');

select * from finish();
rollback;
