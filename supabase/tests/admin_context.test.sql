-- Lot P6 · P6-01 · admin_context : le contexte de chaque page de l'administration en un appel. Autorisé, refusé, choix
-- de l'église active (jamais cru sur parole), session déconnectée à distance, aal1, isolation entre églises et entre
-- communautés, anon refusé, service_role sans droit. Comptes (seed.sql) : pasteur@ (pasteur principal de
-- Saint-Hyacinthe 0c…01), adjoint@ (pasteur adjoint), multi@ (média à Saint-Hyacinthe, super admin à Montréal 0c…03),
-- fidele@ (aucun rôle), superadmin-test@ (Église test 0c…02, autre communauté). Tout est annulé.
-- Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(30);

create temporary table ac_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on ac_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from ac_sessions;
create function tests.ac_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.ac_sessions where email = p_email)))::text, true);
end;
$$;
create temporary table ac_c as select
  '0a000000-0000-4000-8000-000000000001'::uuid as vdh,
  '0a000000-0000-4000-8000-000000000002'::uuid as autre_communaute,
  '0c000000-0000-4000-8000-000000000001'::uuid as sh,
  '0c000000-0000-4000-8000-000000000002'::uuid as eglise_test,
  '0c000000-0000-4000-8000-000000000003'::uuid as montreal;
grant select on ac_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Le pasteur principal de Saint-Hyacinthe : tout le contexte, identique aux fonctions qu'il remplace
-- ---------------------------------------------------------------------------
select tests.ac_login('pasteur@test.local');
create temporary table ac_r as select public.admin_context((select vdh from ac_c)) as r;
select is((select r -> 'churches' from ac_r),
  (select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'timezone', c.timezone, 'is_super_admin', c.is_super_admin)
     order by c.name) from public.admin_churches((select vdh from ac_c)) c),
  'pasteur : ses églises, celles d''admin_churches');
select is((select (r ->> 'active_church_id')::uuid from ac_r), (select sh from ac_c), 'pasteur : église active Saint-Hyacinthe');
select is((select (r ->> 'session_active')::boolean from ac_r), true, 'pasteur : session active');
select is((select r -> 'person' ->> 'id' from ac_r), 'ad000000-0000-4000-8000-000000000002', 'pasteur : sa fiche');
select is((select r -> 'roles' from ac_r), '["pastor"]'::jsonb, 'pasteur : ses rôles dans l''église active');
select is((select (r ->> 'is_principal_pastor')::boolean from ac_r), true, 'pasteur : pasteur principal');
select is((select r -> 'modules' from ac_r),
  (select coalesce(jsonb_agg(m.module_key order by m.module_key), '[]'::jsonb)
   from public.church_modules((select sh from ac_c)) m where m.enabled),
  'pasteur : les modules activés, ceux de church_modules');
select is((select (r ->> 'sensitive_notes')::boolean from ac_r),
  public.has_sensitive_access((select sh from ac_c), 'pastoral_notes'), 'pasteur : notes confidentielles, comme has_sensitive_access');
drop table ac_r;

-- Le pasteur adjoint : pasteur, mais pas principal
select tests.ac_login('adjoint@test.local');
select is((select (public.admin_context((select vdh from ac_c)) ->> 'is_principal_pastor')::boolean), false,
  'adjoint : pas pasteur principal');

-- ---------------------------------------------------------------------------
-- 2. Le choix de l'église active (cookie) : retenu seulement s'il désigne une église administrée
-- ---------------------------------------------------------------------------
select tests.ac_login('multi@test.local');
select is((select jsonb_array_length(public.admin_context((select vdh from ac_c)) -> 'churches')), 2, 'multi : deux églises');
select is((select (public.admin_context((select vdh from ac_c)) ->> 'active_church_id')::uuid), (select montreal from ac_c),
  'sans choix : la première par nom (Montréal)');
select is((select public.admin_context((select vdh from ac_c)) -> 'roles'), '["super_admin"]'::jsonb, '... ses rôles à Montréal');
select is((select (public.admin_context((select vdh from ac_c), (select sh from ac_c)) ->> 'active_church_id')::uuid),
  (select sh from ac_c), 'choix Saint-Hyacinthe : retenu');
select is((select public.admin_context((select vdh from ac_c), (select sh from ac_c)) -> 'roles'), '["media"]'::jsonb,
  '... et ses rôles suivent l''église choisie');
select is((select (public.admin_context((select vdh from ac_c), (select sh from ac_c)) ->> 'is_principal_pastor')::boolean), false,
  '... sans pasteur principal');
select is((select (public.admin_context((select vdh from ac_c), (select eglise_test from ac_c)) ->> 'active_church_id')::uuid),
  (select montreal from ac_c), 'choix d''une église d''une autre communauté : ignoré');
select is((select (public.admin_context((select vdh from ac_c), gen_random_uuid()) ->> 'active_church_id')::uuid),
  (select montreal from ac_c), 'choix inconnu : ignoré');

-- ---------------------------------------------------------------------------
-- 3. Refusé : aucun rôle, autre communauté
-- ---------------------------------------------------------------------------
select tests.ac_login('fidele@test.local');
select is((select public.admin_context((select vdh from ac_c)) -> 'churches'), '[]'::jsonb, 'fidèle : aucune église administrée');
select is((select public.admin_context((select vdh from ac_c)) ->> 'active_church_id'), null, '... aucune église active');
select is((select public.admin_context((select vdh from ac_c)) -> 'roles'), '[]'::jsonb, '... aucun rôle');
select tests.ac_login('superadmin-test@test.local');
select is((select public.admin_context((select vdh from ac_c)) -> 'churches'), '[]'::jsonb,
  'super admin d''une autre communauté : rien ici');
select is((select public.admin_context((select vdh from ac_c)) -> 'person'), 'null'::jsonb, '... pas même sa fiche');
select is((select (public.admin_context((select autre_communaute from ac_c)) ->> 'active_church_id')::uuid),
  (select eglise_test from ac_c), '... mais son église dans sa communauté');
select tests.ac_login('pasteur@test.local');
select is((select public.admin_context((select autre_communaute from ac_c)) -> 'churches'), '[]'::jsonb,
  'pasteur de Saint-Hyacinthe dans l''autre communauté : rien');

-- ---------------------------------------------------------------------------
-- 4. Session déconnectée à distance (V02-16), mot de passe seulement (aal1)
-- ---------------------------------------------------------------------------
select tests.clear_authentication();
select tests.authenticate_as('pasteur@test.local');
select is((select public.admin_context((select vdh from ac_c))
             - 'churches'),
  '{"session_active": false, "active_church_id": null, "person": null, "roles": [], "is_principal_pastor": false,
    "modules": [], "sensitive_notes": false}'::jsonb,
  'session supprimée : ni église active, ni fiche, ni rôles, ni modules');
select is((select jsonb_array_length(public.admin_context((select vdh from ac_c)) -> 'churches')), 1,
  '... ses églises restent (ordre des refus de verifierAccesAdmin)');
select tests.ac_login('pasteur@test.local', 'aal1');
select is((select (public.admin_context((select vdh from ac_c)) ->> 'is_principal_pastor')::boolean), false,
  'aal1 : pas pasteur principal (has_aal2)');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 5. anon refusé, service_role sans droit, SECURITY INVOKER
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select public.admin_context('0a000000-0000-4000-8000-000000000001') $$, '42501', null,
  'anon : refusé');
reset role;
select is(has_function_privilege('service_role', 'public.admin_context(uuid, uuid)', 'execute'), false,
  'service_role : aucun droit');
select is((select prosecdef from pg_proc where oid = 'public.admin_context(uuid, uuid)'::regprocedure), false,
  'SECURITY INVOKER : aucun droit nouveau');

select * from finish();
rollback;
