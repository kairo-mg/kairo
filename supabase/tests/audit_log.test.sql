-- V02-06 · Journal d'audit : ce qui est écrit, par qui, en mode masqué ; personne ne le modifie ; seul le super admin
-- de l'église le lit. S'appuie sur les données de test (seed.sql) et les aides de _helpers.sql.
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(33);

-- ---------------------------------------------------------------------------
-- 1. Le déclencheur est posé sur CHAQUE table métier (toute table de public qui a community_id), sauf le journal
-- ---------------------------------------------------------------------------
select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname <> 'audit_log'
      and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'community_id' and not a.attisdropped)
      and not exists (
        select 1 from pg_trigger t
        where t.tgrelid = c.oid and not t.tgisinternal and t.tgfoid = 'public.audit_trigger()'::regprocedure
      )
  $$,
  'chaque table métier de public a le déclencheur d''audit (une nouvelle table qui l''oublie fait échouer ce test)'
);

-- ---------------------------------------------------------------------------
-- 2. Ce qui est écrit (en tant que propriétaire, sans session : auteur inconnu)
-- ---------------------------------------------------------------------------
insert into public.persons (id, community_id, first_name, last_name)
values ('00000000-0000-0000-0000-00000000ad01', '0a000000-0000-4000-8000-000000000001', 'Audit', 'Test');
select is(
  (select action || ' ' || (after ->> 'first_name') || ' ' || coalesce(before::text, 'null')
   from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad01'),
  'insert Audit null',
  'insert : la ligne après, rien avant'
);
select is(
  (select actor_user_id is null and actor_person_id is null and church_id is null
   from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad01'),
  true,
  'sans session : auteur inconnu ; une fiche (persons) n''a pas d''église'
);

update public.persons set first_name = 'Audité' where id = '00000000-0000-0000-0000-00000000ad01';
select is(
  (select (before ->> 'first_name') || ' -> ' || (after ->> 'first_name')
   from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad01' and action = 'update'),
  'Audit -> Audité',
  'update : avant et après'
);

update public.persons set first_name = 'Audité' where id = '00000000-0000-0000-0000-00000000ad01';
select is(
  (select count(*)::int from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad01' and action = 'update'),
  1,
  'une mise à jour qui ne change rien n''est pas journalisée'
);

insert into public.memberships (id, community_id, church_id, person_id, status)
values ('00000000-0000-0000-0000-00000000ae01', '0a000000-0000-4000-8000-000000000001',
        '0c000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-00000000ad01', 'visitor');
update public.memberships set archived_at = now() where id = '00000000-0000-0000-0000-00000000ae01';
select is(
  (select action from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ae01' order by at desc, action limit 1),
  'archive',
  'archiver (archived_at nul -> date) est journalisé comme « archive »'
);
select is(
  (select church_id from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ae01' and action = 'insert'),
  '0c000000-0000-4000-8000-000000000001'::uuid,
  'une ligne d''église garde son église'
);

-- Retrait d'un rôle (critère d'acceptation : chaque attribution ou retrait de rôle apparaît dans audit_log)
delete from public.member_roles where id = 'af000000-0000-4000-8000-000000000008';
select is(
  (select action || ' ' || (before ->> 'role') || ' ' || coalesce(after::text, 'null')
   from public.audit_log where row_id = 'af000000-0000-4000-8000-000000000008' and action = 'delete'),
  'delete media null',
  'delete : la ligne avant, rien après (retrait du rôle média)'
);
select is(
  (select count(*)::int from public.audit_log where row_id = 'af000000-0000-4000-8000-000000000002' and action = 'insert'),
  1,
  'l''attribution du rôle de pasteur principal (données de test) est journalisée'
);

-- ---------------------------------------------------------------------------
-- 3. L'auteur : avec une session (le compte et sa fiche) et le rôle de l'API qui a écrit
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"ab000000-0000-4000-8000-000000000002","role":"service_role"}', true);
set local role service_role;
update public.persons set phone = '000' where id = '00000000-0000-0000-0000-00000000ad01';
reset role;
select set_config('request.jwt.claims', '', true);
select is(
  (select actor_user_id::text || ' ' || actor_person_id::text || ' ' || actor_db_role
   from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad01' and after ->> 'phone' = '000'),
  'ab000000-0000-4000-8000-000000000002 ad000000-0000-4000-8000-000000000002 service_role',
  'auteur : le compte, sa fiche dans la communauté, et le rôle de l''API (ici la clé secrète)'
);

-- ---------------------------------------------------------------------------
-- 4. Mode masqué (tables sensibles : notes en 0.5.0, dons en 0.7.0) : les noms des colonnes, jamais les valeurs
-- ---------------------------------------------------------------------------
create table public.zz_sensible_de_test (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null,
  church_id uuid,
  contenu text
);
create trigger audit after insert or update or delete on public.zz_sensible_de_test
  for each row execute function public.audit_trigger('masque');
insert into public.zz_sensible_de_test (id, community_id, church_id, contenu)
values ('00000000-0000-0000-0000-00000000c0de', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001', 'SECRET-PASTORAL');
update public.zz_sensible_de_test set contenu = 'AUTRE-SECRET' where id = '00000000-0000-0000-0000-00000000c0de';
select is(
  (select count(*)::int from public.audit_log where row_id = '00000000-0000-0000-0000-00000000c0de' and masked),
  2,
  'mode masqué : l''insertion et la modification sont journalisées'
);
select is(
  (select count(*)::int from public.audit_log where row_id = '00000000-0000-0000-0000-00000000c0de'
     and (coalesce(before::text, '') || coalesce(after::text, '')) ~ 'SECRET'),
  0,
  'mode masqué : aucune valeur (ni avant, ni après) n''est écrite'
);
select is(
  (select after -> 'colonnes' from public.audit_log where row_id = '00000000-0000-0000-0000-00000000c0de' and action = 'update'),
  '["contenu"]'::jsonb,
  'mode masqué : seulement le nom de la colonne changée'
);

-- Une table métier sans community_id est refusée par le déclencheur (règle 1)
create table public.zz_sans_communaute (id uuid primary key default gen_random_uuid());
create trigger audit after insert on public.zz_sans_communaute for each row execute function public.audit_trigger();
select throws_ok($$ insert into public.zz_sans_communaute default values $$, 'P0001', null,
  'une table sans community_id ne peut pas être journalisée : erreur, pas de trou dans le journal');

-- ---------------------------------------------------------------------------
-- 5. Personne ne modifie ni n'efface le journal
-- ---------------------------------------------------------------------------
select throws_ok($$ update public.audit_log set action = 'insert' where row_id = '00000000-0000-0000-0000-00000000ad01' $$,
  '42501', null, 'propriétaire de la base : UPDATE refusé');
select throws_ok($$ delete from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad01' $$,
  '42501', null, 'propriétaire de la base : DELETE refusé');
select throws_ok($$ truncate public.audit_log $$, '42501', null, 'propriétaire de la base : TRUNCATE refusé');

set local role service_role;
select throws_ok($$ insert into public.audit_log (community_id, actor_db_role, table_name, row_id, action) values ('0a000000-0000-4000-8000-000000000001', 'x', 'persons', gen_random_uuid(), 'insert') $$,
  '42501', null, 'clé secrète (service_role) : ne peut pas écrire dans le journal');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'clé secrète (service_role) : ne peut pas effacer le journal');
reset role;

select tests.authenticate_as('superadmin@test.local', 'aal2');
select throws_ok($$ insert into public.audit_log (community_id, actor_db_role, table_name, row_id, action) values ('0a000000-0000-4000-8000-000000000001', 'x', 'persons', gen_random_uuid(), 'insert') $$,
  '42501', null, 'super admin : ne peut pas écrire dans le journal');
select throws_ok($$ update public.audit_log set action = 'insert' $$, '42501', null, 'super admin : ne peut pas réécrire le journal');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 6. Lecture : le super admin de l'église seulement
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select * from public.audit_log $$, '42501', null, 'non connecté : aucun droit');
reset role;

select tests.authenticate_as('superadmin@test.local');
select ok((select count(*) > 0 from public.audit_log where church_id = '0c000000-0000-4000-8000-000000000001'),
  'super admin de Saint-Hyacinthe : il lit le journal de son église');
select ok((select count(*) > 0 from public.audit_log where table_name = 'persons' and row_id = 'ad000000-0000-4000-8000-000000000009'),
  'super admin de Saint-Hyacinthe : il lit l''historique des fiches de son église');
select ok((select count(*) > 0 from public.audit_log where table_name = 'territories'),
  'super admin de Saint-Hyacinthe : il lit l''historique des territoires de sa communauté');
select is_empty($$ select 1 from public.audit_log where community_id = '0a000000-0000-4000-8000-000000000002' $$,
  'super admin de Saint-Hyacinthe : rien de l''Église test');
select tests.clear_authentication();

select tests.authenticate_as('superadmin-test@test.local');
select ok((select count(*) > 0 from public.audit_log), 'super admin de l''Église test : il lit le journal de son église');
select is_empty($$ select 1 from public.audit_log where community_id = '0a000000-0000-4000-8000-000000000001' $$,
  'super admin de l''Église test : rien de Saint-Hyacinthe');
select tests.clear_authentication();

select tests.authenticate_as('pasteur@test.local');
select is_empty($$ select 1 from public.audit_log $$, 'pasteur : ne lit pas le journal (cahier 8 : super admin seulement)');
select tests.clear_authentication();

select tests.authenticate_as('tresorier@test.local');
select is_empty($$ select 1 from public.audit_log $$, 'trésorier : ne lit pas le journal');
select tests.clear_authentication();

select tests.authenticate_as('fidele@test.local');
select is_empty($$ select 1 from public.audit_log $$, 'fidèle : ne lit pas le journal, pas même l''historique de sa fiche');
select tests.clear_authentication();

-- Une fiche d'une église de la communauté n'est pas visible du super admin d'une AUTRE église de la même communauté
insert into kairo.churches (id, community_id, cell_id, slug, name, city, country, locale, timezone, currency)
select '00000000-0000-0000-0000-00000000c4c4', '0a000000-0000-4000-8000-000000000001', id, 'autre-vdh', 'Autre VdH', 'Ville', 'CA', 'fr', 'America/Toronto', 'CAD'
from kairo.cells where region = 'ca-central';
insert into public.persons (id, community_id, first_name, last_name)
values ('00000000-0000-0000-0000-00000000ad02', '0a000000-0000-4000-8000-000000000001', 'Ailleurs', 'Test');
insert into public.memberships (community_id, church_id, person_id, status)
values ('0a000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-00000000c4c4', '00000000-0000-0000-0000-00000000ad02', 'member');
select tests.authenticate_as('superadmin@test.local');
select is_empty($$ select 1 from public.audit_log where row_id = '00000000-0000-0000-0000-00000000ad02' $$,
  'super admin de Saint-Hyacinthe : pas l''historique d''une fiche d''une autre église de la communauté');
select tests.clear_authentication();

select is(has_function_privilege('authenticated', 'public.audit_trigger()', 'execute'), false,
  'le déclencheur ne s''appelle pas par l''API');

select * from finish();
rollback;
