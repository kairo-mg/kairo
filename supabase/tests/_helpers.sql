-- Aides des tests pgTAP (V02-05) : se mettre dans la peau d'un compte de test, puis en sortir.
--
--   select tests.authenticate_as('pasteur@test.local');          -- connecté AVEC double authentification (aal2)
--   select tests.authenticate_as('pasteur@test.local', 'aal1');  -- mot de passe seulement : aucun droit d'administration
-- aal2 par défaut (V02-11) : c'est le cas réel d'un responsable connecté ; un fidèle (connexion par code) est en aal1,
-- mais ses droits sur ses propres données ne dépendent pas d'aal.
--   select tests.clear_authentication();                         -- redevenir le propriétaire de la base
--
-- Comment ça marche : ce fichier commence par « _ » ; « supabase test db » exécute les fichiers dans l'ordre
-- alphabétique, il passe donc EN PREMIER. Il n'est PAS dans une transaction annulée : ses fonctions restent dans la base
-- de test pour les fichiers suivants (« create or replace » : on peut le relancer autant de fois qu'on veut).
--
-- Ces fonctions n'existent QUE dans les bases de test (local, CI) : elles ne sont dans aucune migration, donc jamais
-- en préproduction ni en production. Le schéma « tests » n'est pas exposé par l'API (seul « public » l'est).
-- Si vous lancez un seul fichier de test sur une base neuve, lancez d'abord celui-ci.

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Se mettre dans la peau d'un compte : les revendications du jeton (comme Supabase Auth les poserait), puis le rôle
-- « authenticated ». Le compte doit exister (données de test) : sinon, erreur, plutôt qu'un test qui passerait à vide.
create or replace function tests.authenticate_as(p_email text, p_aal text default 'aal2')
returns void
language plpgsql
as $$
declare
  v_id uuid;
begin
  select id into v_id from auth.users where email = p_email;
  if v_id is null then
    raise exception 'tests.authenticate_as : aucun compte de test « % »', p_email;
  end if;
  if p_aal not in ('aal1', 'aal2') then
    raise exception 'tests.authenticate_as : niveau d''assurance inconnu « % »', p_aal;
  end if;
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_id, 'role', 'authenticated', 'aal', p_aal, 'email', p_email)::text,
    true
  );
  execute 'set local role authenticated';
end;
$$;

-- Redevenir le propriétaire de la base, sans session
create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  execute 'reset role';
end;
$$;

grant execute on function tests.authenticate_as(text, text) to anon, authenticated;
grant execute on function tests.clear_authentication() to anon, authenticated;

-- Ce fichier est aussi un test (pg_prove l'exige) : les aides existent
select plan(2);
select has_function('tests', 'authenticate_as', array['text', 'text'], 'l''aide authenticate_as existe');
select has_function('tests', 'clear_authentication', 'l''aide clear_authentication existe');
select * from finish();
