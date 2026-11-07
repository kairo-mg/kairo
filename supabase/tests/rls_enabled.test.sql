-- Règle 1 : aucune table sans RLS.
-- Ce test garde les futures tables : toute table créée dans public ou kairo sans RLS le fera échouer.
begin;
select plan(1);

select is_empty(
  $$
    select n.nspname || '.' || c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in ('public', 'kairo')
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'Toutes les tables des schémas public et kairo ont la RLS activée'
);

select * from finish();
rollback;
