-- V02-04 · Garde-fou des droits sur les tables de public : jamais TRUNCATE, TRIGGER, REFERENCES ni MAINTAIN pour
-- anon ou authenticated. TRUNCATE ne passe pas par la RLS : un compte qui ne voit aucune ligne pouvait vider une table.
-- Ce test garde les tables FUTURES : toute table qui retrouverait ces droits le fera échouer.
-- Comment lancer : pnpm test:db.
begin;
select plan(5);

select is_empty(
  $$
    select c.oid::regclass::text || ' -> ' || r.rolname || ' : ' || p.droit
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    cross join (values ('anon'), ('authenticated')) as r (rolname)
    cross join (values ('TRUNCATE'), ('TRIGGER'), ('REFERENCES'), ('MAINTAIN')) as p (droit)
    where n.nspname = 'public'
      and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege(r.rolname, c.oid, p.droit)
  $$,
  'aucune table de public ne donne TRUNCATE, TRIGGER, REFERENCES ni MAINTAIN à anon ou authenticated'
);

-- Une table créée MAINTENANT par une migration (rôle postgres) naît sans ces droits (droits par défaut)
create table public.table_future_de_test (id int);
select is(has_table_privilege('authenticated', 'public.table_future_de_test', 'TRUNCATE'), false,
  'une nouvelle table naît sans TRUNCATE pour authenticated');
select is(has_table_privilege('anon', 'public.table_future_de_test', 'MAINTAIN'), false,
  'une nouvelle table naît sans MAINTAIN pour anon');

-- L'essai qui a révélé la faille : il est maintenant refusé
set local role authenticated;
select throws_ok($$ truncate public.church_settings $$, '42501', null, 'un compte connecté ne peut plus vider church_settings');
select throws_ok($$ truncate public.persons cascade $$, '42501', null, 'un compte connecté ne peut pas vider persons');
reset role;

select * from finish();
rollback;
