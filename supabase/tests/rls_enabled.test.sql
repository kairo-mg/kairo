-- Règle 1 : aucune table sans RLS.
-- Ce test garde les futures tables : toute table créée dans public sans RLS le fera échouer.
-- V01-05 y ajoutera le schéma kairo.
begin;
select plan(1);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'Toutes les tables du schéma public ont la RLS activée'
);

select * from finish();
rollback;
