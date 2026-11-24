-- V06-03 · Le verset du jour : 366 versets, lecture par les comptes connectés seulement, aucune écriture, et le
-- changement à minuit dans le fuseau de l'église (critère : « Le verset change à minuit, heure de Montréal »).
-- Comment lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(13);

select is((select count(*)::int from public.daily_verses where locale = 'fr'), 366, '366 versets en français');
select is((select count(distinct day_of_year)::int from public.daily_verses where locale = 'fr'
  and day_of_year between 1 and 366), 366, 'un verset pour chaque jour, du 1er au 366e');
select is((select count(distinct reference)::int from public.daily_verses where locale = 'fr'), 366,
  'jamais deux fois le même verset dans l''année');

select is(public.leap_day_of_year('2024-02-29'), 60::smallint, 'le 29 février est le jour 60');
select is(public.leap_day_of_year('2025-03-01'), 61::smallint, 'le 1er mars est le jour 61, même une année non bissextile');
select is(public.leap_day_of_year('2026-12-25'), 360::smallint, 'le 25 décembre est le jour 360');

-- Vases d'honneur Saint-Hyacinthe : fuseau America/Toronto (UTC-5 en décembre)
select tests.authenticate_as('fidele@test.local', 'aal1');
select is((select reference from public.verse_of_the_day('0c000000-0000-4000-8000-000000000001', '2026-12-25T05:30:00Z')),
  'Luc 2.11', '25 décembre, 0 h 30 à Montréal : le verset de Noël');
select isnt((select reference from public.verse_of_the_day('0c000000-0000-4000-8000-000000000001', '2026-12-25T04:30:00Z')),
  'Luc 2.11', '24 décembre, 23 h 30 à Montréal (déjà le 25 en UTC) : pas encore');
select is((select reference from public.verse_of_the_day('0c000000-0000-4000-8000-000000000001', '2027-01-01T05:00:00Z')),
  'Genèse 1.1', '1er janvier, minuit à Montréal : Genèse 1.1');
select ok((select count(*) from public.daily_verses) > 0, 'un compte connecté lit les versets');
select throws_ok($$ insert into public.daily_verses values (1, 'en', 'John 3.16', 'For God so loved the world.') $$,
  '42501', null, 'aucune écriture, même pour un compte connecté');
select tests.clear_authentication();

set local role anon;
select throws_ok($$ select count(*) from public.daily_verses $$, '42501', null, 'un visiteur non connecté ne lit pas la table');
select throws_ok($$ select * from public.verse_of_the_day('0c000000-0000-4000-8000-000000000001') $$, '42501', null,
  '... ni la fonction');
reset role;

select * from finish();
rollback;
