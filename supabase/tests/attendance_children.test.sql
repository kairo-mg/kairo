begin;
select plan(15);
-- Les occurrences de ce test sont en cours pour exercer la fenêtre de preuve physique.
insert into public.service_types(id,community_id,church_id,name) values('ed000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001','Présences (fictif)');
insert into public.service_schedules(id,community_id,church_id,service_type_id,title,local_start,duration_minutes,audience,location) values('ed000000-0000-4000-8000-000000000002','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001','ed000000-0000-4000-8000-000000000001','Présences (fictif)',now()::timestamp,90,'church','Salle (fictif)');
insert into public.services(id,community_id,church_id,schedule_id,service_type_id,title,starts_at,ends_at,occurrence_at,audience,location) values('ed000000-0000-4000-8000-000000000003','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001','ed000000-0000-4000-8000-000000000002','ed000000-0000-4000-8000-000000000001','Présences (fictif)',now(),now()+interval '90 minutes',now(),'church','Salle (fictif)');
select is((select count(*)::int from public.scanned_children('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009')),1,'le parent retrouve seulement son enfant');
select throws_ok($$select public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now(),array['ad000000-0000-4000-8000-000000000008'::uuid])$$,'42501',null,'un tiers ne peut pas être coché comme enfant');
select is((select count(*)::int from public.attendances where service_id='ed000000-0000-4000-8000-000000000003'),0,'sélection refusée : aucun écrit du parent');
select ok(public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now(),array['ad000002-0000-4000-8000-000000000001'::uuid]) is not null,'le parent et son enfant pointent ensemble');
select is((select count(*)::int from public.attendances where service_id='ed000000-0000-4000-8000-000000000003'),2,'deux présences seulement');
select ok(public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now(),array['ad000002-0000-4000-8000-000000000001'::uuid]) is not null,'le renvoi est idempotent');
select is((select count(*)::int from public.attendances where service_id='ed000000-0000-4000-8000-000000000003'),2,'aucun doublon familial');

select is(public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now()-interval '20 minutes','{}'::uuid[]),null::uuid,'preuve expirée : aucun pointage familial');
select is(public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now()+interval '1 minute','{}'::uuid[]),null::uuid,'preuve future : refus');
update public.memberships set archived_at=now() where person_id='ad000002-0000-4000-8000-000000000001';
select is((select count(*)::int from public.scanned_children('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009')),0,'enfant archivé exclu de la sélection');
select throws_ok($$select public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now(),array['ad000002-0000-4000-8000-000000000001'::uuid])$$,'42501',null,'enfant archivé : refus côté base');
select tests.authenticate_as('fidele@test.local','aal1');
select throws_ok($$select * from public.scanned_children('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009')$$,'42501',null,'le navigateur ne forge pas une recherche de parent');
select throws_ok($$select public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now(),'{}'::uuid[])$$,'42501',null,'le navigateur ne forge pas une preuve physique');
select tests.clear_authentication();
update kairo.community_modules set enabled=false where community_id='0a000000-0000-4000-8000-000000000001' and module_key='presences';
select is((select count(*)::int from public.scanned_children('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009')),0,'module fermé : pas de sélection');
select is(public.confirm_scanned_family('0a000000-0000-4000-8000-000000000001','saint-hyacinthe','ed000000-0000-4000-8000-000000000003','ab000000-0000-4000-8000-000000000009',now(),'{}'::uuid[]),null::uuid,'module fermé : pas de pointage');
select * from finish();
rollback;
