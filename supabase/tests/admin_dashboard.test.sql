-- Lot P6 · admin_dashboard : le tableau de bord en un appel, avec LES MÊMES CHIFFRES que les fonctions qu'il compose
-- (dashboard_kpis, dashboard_tribes, dashboard_weekly_presence, dashboard_monthly, donation_totals), sur les données
-- fictives du lot 30 (juin 2030, Montréal 0c…03) ; filtres ; tribu inconnue ; droits ; isolation ; aucune donnée
-- personnelle. Date fixe : jeudi 20 juin 2030, midi. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(26);

create temporary table ad_sessions as select email, id as user_id, gen_random_uuid() as session_id from auth.users;
grant select on ad_sessions to authenticated;
insert into auth.sessions (id, user_id, aal, created_at, updated_at)
  select session_id, user_id, 'aal2', now(), now() from ad_sessions;
create function tests.ad_login(p_email text, p_aal text default 'aal2') returns void language plpgsql as $$
begin
  perform tests.clear_authentication();
  perform tests.authenticate_as(p_email, p_aal);
  perform set_config('request.jwt.claims', (current_setting('request.jwt.claims')::jsonb
    || jsonb_build_object('session_id', (select session_id from pg_temp.ad_sessions where email = p_email)))::text, true);
end;
$$;

-- Montréal (0c…03). Deux types : le culte du dimanche (A) et la prière du mercredi (B), en juin 2030.
-- P1 = Lumière (serie-fidele, Tribu Nord), P2 = Agenda (agenda-fidele), P3 = Espérance (moi-fidele, Tribu Nord).
--   dim. 2 juin  (A) : P1, P2        → 2
--   dim. 9 juin  (A) : P1, P2, P3    → 3
--   dim. 16 juin (A) : P1            → 1
--   mer. 19 juin (B) : P2, P3 (P3 visiteur) → 2, dont 1 visiteur
-- Calculs à la main (juin, au 20 juin) : dernier culte = prière (2, 1 visiteur) ; moyenne des 4 derniers = (2+1+3+2)/4 = 2 ;
-- moyenne de la période = 2 ; mai : aucun culte. Type A : dernier = 16 juin (1), moyenne des 4 derniers = (1+3+2)/3 = 2.
-- Tribu Nord : 1, 2, 1, 1 → dernier 1, moyenne des 4 = 1,25 → 1.
insert into public.service_types (id, community_id, church_id, name) values
  ('a7000030-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Culte (tableau)'),
  ('a7000030-0000-4000-8000-00000000000b', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'Prière (tableau)');
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes, audience, location) values
  ('a7100030-0000-4000-8000-00000000000a', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000030-0000-4000-8000-00000000000a', 'Culte (tableau)', '2030-06-02 10:00', 90, 'church', 'Salle'),
  ('a7100030-0000-4000-8000-00000000000b', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'a7000030-0000-4000-8000-00000000000b', 'Prière (tableau)', '2030-06-19 19:00', 60, 'church', 'Salle');
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at, occurrence_at, audience, location)
select ('a7200030-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       ('a7100030-0000-4000-8000-00000000000' || t)::uuid, ('a7000030-0000-4000-8000-00000000000' || t)::uuid, titre,
       d at time zone 'America/Toronto', (d + interval '1 hour') at time zone 'America/Toronto', d at time zone 'America/Toronto',
       'church', 'Salle'
from (values ('1', 'a', 'Culte (tableau)', timestamp '2030-06-02 10:00'), ('2', 'a', 'Culte (tableau)', timestamp '2030-06-09 10:00'),
             ('3', 'a', 'Culte (tableau)', timestamp '2030-06-16 10:00'), ('4', 'b', 'Prière (tableau)', timestamp '2030-06-19 19:00'))
  as v (n, t, titre, d);
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
select '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
       ('a7200030-0000-4000-8000-00000000000' || n)::uuid, p::uuid, 'manual', v
from (values ('1', 'ad000011-0000-4000-8000-000000000001', false), ('1', 'ad00000f-0000-4000-8000-000000000001', false),
             ('2', 'ad000011-0000-4000-8000-000000000001', false), ('2', 'ad00000f-0000-4000-8000-000000000001', false),
             ('2', 'ad000012-0000-4000-8000-000000000001', false), ('3', 'ad000011-0000-4000-8000-000000000001', false),
             ('4', 'ad00000f-0000-4000-8000-000000000001', false), ('4', 'ad000012-0000-4000-8000-000000000001', true))
  as x (n, p, v);
-- Nouveaux venus : Agenda arrivé le 5 juin, Notification le 10 mai
update public.memberships set joined_at = timestamptz '2030-06-05 12:00 America/Toronto' where id = 'ae00000f-0000-4000-8000-000000000001';
update public.memberships set joined_at = timestamptz '2030-05-10 12:00 America/Toronto' where id = 'ae000010-0000-4000-8000-000000000001';
-- Des dons en juin : quête 300,00 (Offrande) et un don nominatif 50,00 (Dîme)
insert into public.donations (community_id, church_id, category_id, payment_method_id, amount_cents, currency, donated_on, person_id, recorded_by) values
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000002',
   'd0d00013-0000-4000-8000-000000000001', 30000, 'CAD', '2030-06-16', null, 'ad000013-0000-4000-8000-000000000001'),
  ('0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003', 'd0c00013-0000-4000-8000-000000000001',
   'd0d00013-0000-4000-8000-000000000001', 5000, 'CAD', '2030-06-16', 'ad000011-0000-4000-8000-000000000001', 'ad000013-0000-4000-8000-000000000001');
create temporary table ad_c as select '0c000000-0000-4000-8000-000000000003'::uuid as eglise,
  timestamptz '2030-06-20 12:00 America/Toronto' as quand,
  'd1000011-0000-4000-8000-000000000001'::uuid as nord,
  'a7000030-0000-4000-8000-00000000000a'::uuid as culte;
grant select on ad_c to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Les mêmes chiffres que les fonctions d'origine (sans filtre, puis avec chaque filtre)
-- ---------------------------------------------------------------------------
select tests.ad_login('tableau-pasteur@test.local');
create temporary table ad_r as
select f.periode, f.tribu, f.type,
       public.admin_dashboard(c.eglise, f.periode, f.tribu, f.type, c.quand) as r
from ad_c c, (values ('month', null::uuid, null::uuid), ('quarter', null, null), ('year', null, null),
                     ('month', 'd1000011-0000-4000-8000-000000000001', null),
                     ('month', null, 'a7000030-0000-4000-8000-00000000000a')) as f (periode, tribu, type);
select is((select count(*)::int from ad_r where r is not null), 5, 'le pasteur : cinq tableaux, un par jeu de filtres');
select is((select count(*)::int from ad_r a, ad_c c
           where a.r -> 'kpis' = (select to_jsonb(k) from public.dashboard_kpis(c.eglise, a.periode, a.tribu, a.type, c.quand) k)),
  5, 'indicateurs : identiques à dashboard_kpis, pour chaque filtre');
select is((select count(*)::int from ad_r a, ad_c c
           where a.r -> 'tribes' = (select jsonb_agg(to_jsonb(t)) from public.dashboard_tribes(c.eglise, a.type, c.quand) t)),
  5, 'présence par tribu : identique à dashboard_tribes');
select is((select count(*)::int from ad_r a, ad_c c
           where a.r -> 'weekly' = (select jsonb_agg(to_jsonb(w)) from public.dashboard_weekly_presence(c.eglise, a.tribu, a.type, c.quand) w)),
  5, 'semaines : identiques à dashboard_weekly_presence');
select is((select count(*)::int from ad_r a, ad_c c
           where a.r -> 'monthly' = (select jsonb_agg(to_jsonb(m)) from public.dashboard_monthly(c.eglise, a.tribu, c.quand) m)),
  5, 'mois : identiques à dashboard_monthly');
select is((select count(*)::int from ad_r a, ad_c c
           where a.r -> 'donation_categories' = (select jsonb_agg(to_jsonb(d)) from public.donation_totals(c.eglise,
             (a.r -> 'kpis' ->> 'period_from')::date, (a.r -> 'kpis' ->> 'period_to')::date) d)),
  5, 'dons par catégorie de la période : identiques à donation_totals');
-- Et, pour mémoire, les calculs faits à la main du lot 30
select is((select r -> 'kpis' ->> 'last_present' from ad_r where periode = 'month' and tribu is null and type is null), '2',
  'juin : 2 présents au dernier culte');
select is((select r -> 'kpis' ->> 'donations_cents' from ad_r where periode = 'month' and tribu is null and type is null), '35000',
  'juin : 350,00 $ de dons');
select is((select r -> 'kpis' ->> 'last_present' from ad_r where tribu is not null), '1', 'tribu Nord : 1 présent');
select is((select jsonb_array_length(r -> 'weekly') from ad_r where periode = 'month' and tribu is null and type is null), 12,
  '12 semaines');
select is((select jsonb_array_length(r -> 'monthly') from ad_r where periode = 'month' and tribu is null and type is null), 12,
  '12 mois');
-- Les listes des filtres : celles des tables, triées par nom
select is((select r -> 'tribe_options' from ad_r limit 1),
  (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name) order by t.name) from public.tribes t, ad_c c
   where t.church_id = c.eglise and t.archived_at is null), 'liste des tribus');
select is((select r -> 'service_type_options' from ad_r limit 1),
  (select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name) order by s.name) from public.service_types s, ad_c c
   where s.church_id = c.eglise and s.archived_at is null), 'liste des types de culte');

-- Une tribu inconnue dans l'adresse (d'une autre église) : indicateurs et séries absents, listes gardées
select is((select r -> 'kpis' from (select public.admin_dashboard(c.eglise, 'month', 'd1000000-0000-4000-8000-000000000001', null, c.quand) r
           from ad_c c) x), 'null'::jsonb, 'tribu d''une autre église : aucun indicateur');
select is((select jsonb_array_length(r -> 'tribe_options') from (select public.admin_dashboard(c.eglise, 'month',
           'd1000000-0000-4000-8000-000000000001', null, c.quand) r from ad_c c) x),
  (select jsonb_array_length(r -> 'tribe_options') from ad_r limit 1), '... mais les listes restent');
select throws_ok($$ select public.admin_dashboard((select eglise from ad_c), 'semaine') $$, '23514', null, 'période inconnue : refusée');

-- ---------------------------------------------------------------------------
-- 2. Aucune donnée personnelle : aucune clé de nom, de courriel ou de date de naissance dans la réponse
-- ---------------------------------------------------------------------------
select ok((select bool_and(r::text !~ '(first_name|last_name|email|phone|birth|person_id)') from ad_r),
  'aucune donnée personnelle');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 3. Refusé : null (et jamais un chiffre) pour qui ne lit pas le tableau de bord
-- ---------------------------------------------------------------------------
select tests.ad_login('dons-tresorier@test.local');
select is(public.admin_dashboard((select eglise from ad_c)), null, 'le trésorier : rien');
select tests.ad_login('direct-media@test.local');
select is(public.admin_dashboard((select eglise from ad_c)), null, 'l''équipe média : rien');
select tests.ad_login('tableau-pasteur@test.local', 'aal1');
select is(public.admin_dashboard((select eglise from ad_c)), null, 'sans double authentification : rien');
select tests.ad_login('pasteur@test.local');
select is(public.admin_dashboard((select eglise from ad_c)), null, 'le pasteur d''une autre église de la communauté : rien');
select tests.ad_login('superadmin-test@test.local');
select is(public.admin_dashboard((select eglise from ad_c)), null, 'une autre communauté : rien');
select tests.clear_authentication();
select tests.authenticate_as('tableau-pasteur@test.local');
select is(public.admin_dashboard((select eglise from ad_c)), null, 'session déconnectée à distance : rien');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- 4. anon refusé, service_role sans droit, SECURITY INVOKER
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$ select public.admin_dashboard('0c000000-0000-4000-8000-000000000003') $$, '42501', null, 'anon : refusé');
reset role;
select is(has_function_privilege('service_role', 'public.admin_dashboard(uuid, text, uuid, uuid, timestamptz)', 'execute'),
  false, 'service_role : aucun droit');
select is((select prosecdef from pg_proc where oid = 'public.admin_dashboard(uuid, text, uuid, uuid, timestamptz)'::regprocedure),
  false, 'SECURITY INVOKER : aucun droit nouveau');

select * from finish();
rollback;
