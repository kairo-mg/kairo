-- Lot 33 · V08-01 · Les données de DÉMONSTRATION de la bêta, sur la PRÉPRODUCTION (kairo-staging) : l'Église test
-- seulement (créée par seed-preprod.sql). Toutes FICTIVES : jamais de vraies personnes avant la production (fiche 0.8.0).
--
-- Ce qu'il ajoute, pour que chaque responsable ait de quoi faire sa mission (docs/guides/BETA.md) :
--   - les modules (présences, suivi pastoral, dons, direct, annonces, agenda, série) ;
--   - 3 tribus et 3 départements ;
--   - 30 personnes fictives SANS compte (membres, assemblée, nouveaux venus, visiteurs), réparties dans les tribus ;
--   - un type de culte, 8 dimanches passés avec leurs présences, et les 4 dimanches à venir ;
--   - des catégories et des modes de paiement, et des quêtes sur les dimanches passés (aucun don nominatif).
-- Les COMPTES des responsables ne sont pas ici : chacun reçoit une invitation depuis l'administration (le premier super
-- admin par l'équipe Kaïro), comme en production.
--
-- Comment : coller dans l'éditeur SQL de Supabase de la PRÉPRODUCTION, après seed-preprod.sql. Rejouable : la seconde
-- fois ne change rien (identifiants fixes, « on conflict do nothing »). Les dates partent du jour où on le colle.
-- Testé deux fois de suite en local (pnpm db:reset, puis deux passages).
-- Identifiants : préfixe de… (« démo »), distincts de seed.sql. Une seule transaction : tout passe, ou rien.

begin;

do $$
begin
  if not exists (select 1 from kairo.churches where id = '0c000000-0000-4000-8000-000000000002') then
    raise exception 'L''Église test n''existe pas : coller d''abord supabase/seed-preprod.sql';
  end if;
end;
$$;

-- Les modules de la communauté de test
insert into kairo.community_modules (community_id, module_key, enabled)
select '0a000000-0000-4000-8000-000000000002', cle, true
from unnest(array['presences', 'pastoral_care', 'donations', 'live', 'announcements', 'agenda', 'streak']) as cle
on conflict do nothing;

-- Tribus et départements
insert into public.tribes (id, community_id, church_id, name)
select ('de100000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', nom
from (values (1, 'Tribu Aurore (démo)'), (2, 'Tribu Cèdre (démo)'), (3, 'Tribu Source (démo)')) as v (n, nom)
on conflict do nothing;
insert into public.departments (id, community_id, church_id, name)
select ('de200000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', nom
from (values (1, 'Chorale (démo)'), (2, 'Accueil (démo)'), (3, 'Technique (démo)')) as v (n, nom)
on conflict do nothing;

-- 30 personnes fictives, sans compte. Courriels en .test (domaine réservé : aucun courriel ne peut partir).
-- Statut : 1 à 16 membres, 17 à 24 assemblée, 25 à 27 nouveaux venus (arrivés ces 10 derniers jours), 28 à 30 visiteurs.
insert into public.persons (id, community_id, first_name, last_name, sex, email, phone)
select ('de400000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '0a000000-0000-4000-8000-000000000002',
       (array['Aline', 'Bruno', 'Céline', 'David', 'Élise', 'Fabrice', 'Gaëlle', 'Hugo', 'Inès', 'Jonas'])[1 + (n - 1) % 10],
       'Démo ' || lpad(n::text, 2, '0'),
       case when n % 2 = 0 then 'male' else 'female' end,
       'demo-' || lpad(n::text, 2, '0') || '@eglise-test.test',
       case when n % 3 = 0 then '+1 450 555 01' || lpad(n::text, 2, '0') end
from generate_series(1, 30) n
on conflict do nothing;
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church, joined_at)
select ('de500000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', ('de400000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
       (case when n <= 16 then 'member' when n <= 24 then 'assembly' when n <= 27 then 'newcomer' else 'visitor' end)
         ::public.membership_status,
       true,
       case when n <= 24 then now() - make_interval(days => 60 + n * 20) else now() - make_interval(days => n - 22) end
from generate_series(1, 30) n
on conflict do nothing;
-- Les membres et l'assemblée dans les tribus (une sur trois chacun)
insert into public.group_members (id, community_id, church_id, membership_id, group_type, group_id, status)
select ('de600000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', ('de500000-0000-4000-8000-0000000000' || lpad(n::text, 2, '0'))::uuid,
       'tribe', ('de100000-0000-4000-8000-00000000000' || (1 + n % 3))::uuid, 'active'
from generate_series(1, 24) n
on conflict do nothing;

-- Le culte du dimanche : 8 dimanches passés et les 4 à venir, à 10 h (heure de l'église)
insert into public.service_types (id, community_id, church_id, name) values
  ('de300000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-000000000002',
   'Culte du dimanche (démo)')
on conflict do nothing;
insert into public.service_schedules (id, community_id, church_id, service_type_id, title, local_start, duration_minutes,
                                      audience, location)
select ('de310000-0000-4000-8000-0000000000' || lpad(k::text, 2, '0'))::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', 'de300000-0000-4000-8000-000000000001', 'Culte du dimanche (démo)',
       dimanche + time '10:00', 90, 'church', 'Salle principale (démo)'
-- k = 1 à 8 : les dimanches passés (le plus récent d'abord) ; k = 9 à 12 : les dimanches à venir
from (select k, case when k <= 8 then d - ((extract(isodow from d)::integer) % 7) - 7 * (k - 1)
                     else d + (7 - (extract(isodow from d)::integer) % 7) + 7 * (k - 9) end as dimanche
      from (select (now() at time zone 'America/Toronto')::date - 1 as d) t, generate_series(1, 12) k) v
on conflict do nothing;
insert into public.services (id, community_id, church_id, schedule_id, service_type_id, title, starts_at, ends_at,
                             occurrence_at, audience, location)
select ('de320000-0000-4000-8000-0000000000' || right(s.id::text, 2))::uuid, s.community_id, s.church_id, s.id,
       s.service_type_id, s.title, s.local_start at time zone 'America/Toronto',
       (s.local_start + make_interval(mins => s.duration_minutes)) at time zone 'America/Toronto',
       s.local_start at time zone 'America/Toronto', s.audience, s.location
from public.service_schedules s where s.id::text like 'de310000-%'
on conflict do nothing;

-- Les présences des dimanches passés : environ deux personnes sur trois, jamais les mêmes absents chaque semaine ;
-- les visiteurs viennent une fois, les nouveaux venus depuis leur arrivée
insert into public.attendances (community_id, church_id, service_id, person_id, method, is_visitor)
select '0a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-000000000002', s.id, m.person_id, 'manual',
       m.status = 'visitor'
from public.services s
join public.memberships m on m.church_id = s.church_id and m.id::text like 'de500000-%'
cross join lateral (select right(m.id::text, 2)::integer as n, right(s.id::text, 2)::integer as k) x
where s.id::text like 'de320000-%' and x.k <= 8
  and case m.status
        when 'visitor' then x.k = x.n - 27
        when 'newcomer' then s.starts_at >= m.joined_at
        else (x.n * 7 + x.k * 3) % 10 < 7
      end
on conflict do nothing;

-- Les dons : catégories, modes, et une quête (sans donateur) par dimanche passé
insert into public.donation_categories (id, community_id, church_id, name, position)
select ('de700000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', nom, n
from (values (1, 'Dîme'), (2, 'Offrande'), (3, 'Missions')) as v (n, nom)
on conflict do nothing;
insert into public.payment_methods (id, community_id, church_id, name, position)
select ('de710000-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000002',
       '0c000000-0000-4000-8000-000000000002', nom, n
from (values (1, 'Comptant'), (2, 'Chèque'), (3, 'Virement Interac')) as v (n, nom)
on conflict do nothing;
insert into public.donations (id, community_id, church_id, service_id, category_id, payment_method_id, amount_cents,
                              currency, donated_on, person_id, recorded_by)
select ('de800000-0000-4000-8000-0000000000' || right(s.id::text, 2))::uuid, s.community_id, s.church_id, s.id,
       'de700000-0000-4000-8000-000000000002', 'de710000-0000-4000-8000-000000000001',
       25000 + 1750 * right(s.id::text, 2)::integer, 'CAD', (s.starts_at at time zone 'America/Toronto')::date, null,
       'de400000-0000-4000-8000-000000000001'
from public.services s where s.id::text like 'de320000-%' and right(s.id::text, 2)::integer <= 8
on conflict do nothing;

commit;
