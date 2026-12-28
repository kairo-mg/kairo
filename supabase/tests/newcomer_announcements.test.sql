-- Informations à jour pour tous les fidèles (choix de Melki, 28 déc.) · Une personne qui arrive dans une église reçoit
-- les annonces de l'accueil encore en cours (toute l'église, moins de 30 jours), et rien d'autre. Montréal (0c…03),
-- personnes fictives créées ici. Tout est annulé. Lancer : pnpm db:reset puis pnpm test:db.
begin;
select plan(13);

-- Des annonces de Montréal envoyées AVANT l'arrivée (données fictives)
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status,
                             sent_at, show_on_home, archived_at)
select ('a10000f2-0000-4000-8000-00000000000' || n)::uuid, '0a000000-0000-4000-8000-000000000001', eglise::uuid,
       'ad000004-0000-4000-8000-000000000001', 'Annonce fictive ' || n, 'Texte fictif.', audience::jsonb, array['app'],
       'sent', now() - envoi, accueil, archive
from (values
  (1, '0c000000-0000-4000-8000-000000000003', '{"cible": {"type": "church"}}', interval '2 days', true, null::timestamptz),
  (2, '0c000000-0000-4000-8000-000000000003', '{"cible": {"type": "tribe", "id": "d1000000-0000-4000-8000-000000000003"}}',
      interval '2 days', true, null),
  (3, '0c000000-0000-4000-8000-000000000003', '{"cible": {"type": "church"}}', interval '2 days', false, null),
  (4, '0c000000-0000-4000-8000-000000000003', '{"cible": {"type": "church"}}', interval '40 days', true, null),
  (5, '0c000000-0000-4000-8000-000000000003', '{"cible": {"type": "church"}}', interval '2 days', true, now()),
  (6, '0c000000-0000-4000-8000-000000000001', '{"cible": {"type": "church"}}', interval '2 days', true, null),
  (7, '0c000000-0000-4000-8000-000000000003', '{"cible": {"type": "church"}, "age": {"min": 18}}', interval '2 days', true, null)
) as v (n, eglise, audience, envoi, accueil, archive);

insert into public.persons (id, community_id, first_name, last_name, birth_date) values
  ('ad0000f2-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'Arrivant', 'Fictif', '1990-05-01'),
  ('ad0000f2-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'Petit', 'Fictif', current_date - 8 * 365);

-- Autorisé : l'adulte arrive à Montréal
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae0000f2-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad0000f2-0000-4000-8000-000000000001', 'newcomer', true);
create temporary view recu as
  select m.title from public.message_recipients r join public.messages m on m.id = r.message_id
  where r.person_id = 'ad0000f2-0000-4000-8000-000000000001';
select ok(exists (select 1 from recu where title = 'Annonce fictive 1'),
  'autorisé : l''annonce de l''accueil à toute l''église, envoyée avant son arrivée');
select ok(exists (select 1 from recu where title = 'Annonce fictive 7'),
  'autorisé : une annonce réservée aux adultes, pour un adulte');
select ok(not exists (select 1 from recu where title = 'Annonce fictive 2'),
  'refusé : un message ciblé (une tribu) reste figé à l''envoi (décision 13)');
select ok(not exists (select 1 from recu where title = 'Annonce fictive 3'), 'refusé : un message qui n''est pas sur l''accueil');
select ok(not exists (select 1 from recu where title = 'Annonce fictive 4'), 'refusé : une annonce de plus de 30 jours');
select ok(not exists (select 1 from recu where title = 'Annonce fictive 5'), 'refusé : une annonce retirée');
select ok(not exists (select 1 from recu where title = 'Annonce fictive 6'),
  'isolation : l''annonce d''une autre église (Saint-Hyacinthe) n''arrive pas');
select is((select count(*)::integer from public.notifications where person_id = 'ad0000f2-0000-4000-8000-000000000001'), 0,
  'ni notification : la cloche ne sonne pas pour des nouvelles déjà anciennes');
select is((select count(*)::integer from public.message_recipients
           where person_id = 'ad0000f2-0000-4000-8000-000000000001' and email_status <> 'skipped'), 0, 'ni courriel');

-- Une appartenance déjà active qui change de statut ne reçoit rien de plus
insert into public.messages (id, community_id, church_id, author_person_id, title, body, audience, channels, status,
                             sent_at, show_on_home)
values ('a10000f2-0000-4000-8000-000000000008', '0a000000-0000-4000-8000-000000000001',
        '0c000000-0000-4000-8000-000000000003', 'ad000004-0000-4000-8000-000000000001', 'Annonce fictive 8',
        'Texte fictif.', '{"cible": {"type": "church"}}', array['app'], 'sent', now(), true);
update public.memberships set status = 'member' where id = 'ae0000f2-0000-4000-8000-000000000001';
select ok(not exists (select 1 from recu where title = 'Annonce fictive 8'),
  'déjà membre, un changement de statut : rien de plus (la liste reste celle de l''envoi)');

-- Revenue d'une archive : elle redevient active et reçoit l'annonce en cours
update public.memberships set archived_at = now() where id = 'ae0000f2-0000-4000-8000-000000000001';
update public.memberships set archived_at = null where id = 'ae0000f2-0000-4000-8000-000000000001';
select ok(exists (select 1 from recu where title = 'Annonce fictive 8'), 'revenue d''une archive : l''annonce en cours arrive');

-- Refusé : un enfant ne reçoit jamais une annonce réservée aux adultes (décision 13)
insert into public.memberships (id, community_id, church_id, person_id, status, is_home_church) values
  ('ae0000f2-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000003',
   'ad0000f2-0000-4000-8000-000000000002', 'child', true);
select ok(not exists (select 1 from public.message_recipients r join public.messages m on m.id = r.message_id
                      where r.person_id = 'ad0000f2-0000-4000-8000-000000000002' and m.title = 'Annonce fictive 7'),
  'refusé : un enfant ne reçoit pas l''annonce réservée aux adultes');

-- Refusé : personne ne peut appeler la fonction directement
select is(has_function_privilege('authenticated', 'private.add_current_announcements()', 'execute'), false,
  'refusé : la fonction du déclencheur n''est pas appelable par authenticated');

select * from finish();
rollback;
