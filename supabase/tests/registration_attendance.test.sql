begin;
select plan(10);
-- Les occurrences de ce test sont en cours pour exercer la fenêtre de preuve physique.
insert into public.service_types(id,community_id,church_id,name) values('ed000000-0000-4000-8000-000000000001','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001','Présences (fictif)');
insert into public.service_schedules(id,community_id,church_id,service_type_id,title,local_start,duration_minutes,audience,location) values('ed000000-0000-4000-8000-000000000002','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001','ed000000-0000-4000-8000-000000000001','Présences (fictif)',now()::timestamp,90,'church','Salle (fictif)');
insert into public.services(id,community_id,church_id,schedule_id,service_type_id,title,starts_at,ends_at,occurrence_at,audience,location) values('ed000000-0000-4000-8000-000000000003','0a000000-0000-4000-8000-000000000001','0c000000-0000-4000-8000-000000000001','ed000000-0000-4000-8000-000000000002','ed000000-0000-4000-8000-000000000001','Présences (fictif)',now(),now()+interval '90 minutes',now(),'church','Salle (fictif)');

create temporary table registration_result as select * from public.register_newcomer_with_attendance(
 '0c000000-0000-4000-8000-000000000001',null,'Parent (fictif)','Présence (fictif)','female',null,'+15555550100',null,'friend','newcomer','v1',
 '[{"first_name":"Présent (fictif)","birth_date":"2021-01-01","present":true},{"first_name":"Absent (fictif)","birth_date":"2022-01-01","present":false}]',
 'ed000000-0000-4000-8000-000000000003',now());
select ok((select attendance_recorded from registration_result),'inscription et présence réussissent');
select is((select count(*)::int from public.attendances where service_id='ed000000-0000-4000-8000-000000000003'),2,'le parent et seulement un enfant sont présents');
select is((select count(*)::int from public.attendances a join public.persons p on p.id=a.person_id where p.first_name='Absent (fictif)'),0,'un enfant non coché ne pointe jamais');
select is((select count(*)::int from public.attendances where method='qr_screen'),2,'la méthode vient du serveur');
select ok((select not is_visitor from public.attendances a join public.persons p on p.id=a.person_id where p.first_name='Parent (fictif)'),'nouveau venu de cette église : membre local');
select ok(not (select attendance_recorded from public.register_newcomer_with_attendance(
 '0c000000-0000-4000-8000-000000000001',null,'Tardif (fictif)','Présence (fictif)','male',null,'+15555550101',null,'friend','visitor','v1','[]',
 'ed000000-0000-4000-8000-000000000003',now()-interval '20 minutes')),'vingt minutes : inscription sans présence');
select ok(exists(select 1 from public.persons where first_name='Tardif (fictif)'),'la fiche tardive existe quand même');
select ok(not (select attendance_recorded from public.register_newcomer_with_attendance(
 '0c000000-0000-4000-8000-000000000001',null,'Sans preuve (fictif)','Présence (fictif)','male',null,'+15555550102',null,'friend','newcomer','v1')),'sans preuve : inscription sans présence');
select throws_ok($$ select public.register_newcomer_with_attendance('0c000000-0000-4000-8000-000000000001',null,'Refus (fictif)','Présence (fictif)','male',null,'+15555550103',null,'friend','newcomer','', '[]','ed000000-0000-4000-8000-000000000003',now()) $$,'23514',null,'pas de fiche ni présence sans consentement');
select tests.authenticate_as('fidele@test.local','aal1');
select throws_ok($$ select public.register_newcomer_with_attendance('0c000000-0000-4000-8000-000000000001',null,'Refus (fictif)','Présence (fictif)','male',null,'+15555550103',null,'friend','newcomer','v1') $$,'42501',null,'le navigateur ne peut pas appeler la fonction privilégiée');
select tests.clear_authentication();
select * from finish();
rollback;
