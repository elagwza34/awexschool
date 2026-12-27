create table liveschool_internal.family_requests(id uuid,student uuid,guardian uuid,opened timestamptz,paired timestamptz,closed timestamptz,decision boolean,removing boolean);
create table liveschool_internal.family_intake(request uuid,new_student boolean,contact text,relation text);
create table liveschool_internal.student_clearances(request uuid,cleared_at timestamptz);
create table liveschool_internal.operational_requests(id uuid,actor uuid,student uuid,kind text,body text,submitted timestamptz,decision boolean,reply text,excluded_staff uuid[] default '{}');
create table liveschool_internal.learner_changes(request uuid,student uuid,prior_name text,new_name text,grade text,prior_version uuid);
create table liveschool_internal.learner_details(request uuid,official text,birth date,track text);
create table liveschool_internal.closure_checks(request uuid,executed_at timestamptz);
create function liveschool_internal.student_holds(uuid) returns jsonb language sql as $$select '{"orders":2}'::jsonb$$;
\ir ../../supabase/migrations/20261227020000_student_account_queues.sql
\set a '00000000-0000-4000-8000-000000000003'
\set s '00000000-0000-4000-8000-000000000001'
\set g '00000000-0000-4000-8000-000000000002'
create function public.check_queue(ok boolean) returns void language plpgsql as $$begin if ok is not true then raise exception 'student queue contract failed'; end if;end$$;
update account_roles set role_code='student' where user_id=:'s';
insert into liveschool_internal.family_requests values(gen_random_uuid(),null,:'g',now(),now(),null,null,false);
insert into liveschool_internal.family_intake select id,true,'qa@example.invalid','parent' from liveschool_internal.family_requests;
insert into liveschool_internal.operational_requests(id,actor,student,kind,body,submitted) values(gen_random_uuid(),:'s',:'s','student_closure','reason',now());
select check_queue(not has_function_privilege('anon','public.admin_student_requests(text,text,text,integer,integer)','execute'));
set role authenticated;
set test.actor=:'s';
do $$begin
 begin perform admin_student_requests('closures','','',0,10); raise exception 'student read'; exception when insufficient_privilege then null; end;
 begin perform admin_student_name(auth.uid(),'test','new'); raise exception 'student edit'; exception when insufficient_privilege then null; end;
end$$;
set test.actor=:'a';
select check_queue(admin_student_requests('registrations','pending','',0,10)#>>'{counts,registrations}'='1');
select check_queue(admin_student_requests('guardians','pending','',0,10)->>'total'='0');
select check_queue(admin_student_requests('closures','pending','',0,10)#>>'{rows,0,holds,orders}'='2');
select check_queue(admin_student_name(:'s','test','new name') and not admin_student_name(:'g','test','bad'));
select check_queue(not admin_student_name(:'s','test','stale'));
reset role;
insert into liveschool_internal.student_clearances select id,now() from liveschool_internal.family_requests;
insert into liveschool_internal.operational_requests(id,actor,student,kind,body,submitted) values(gen_random_uuid(),:'s',:'s','learner_record','reason',now());
insert into liveschool_internal.learner_changes select id,student,'old','changed',null,null from liveschool_internal.operational_requests where kind='learner_record';
set role authenticated;
select check_queue(admin_student_requests('registrations','approved','',0,10)->>'total'='1');
select check_queue(admin_student_requests('registrations','pending','',0,10)->>'total'='0');
select check_queue(admin_student_requests('guardians','pending','',0,10)->>'total'='1');
select check_queue(admin_student_requests('changes','pending','new name',0,10)#>>'{rows,0,new_name}'='changed');
select check_queue(not admin_student_name(:'s','new name','conflict'));
select check_queue(admin_student_requests('lookup','',(select '00000000-0000-4000-8000-000000000001'),0,1)->>'total'='0');
set test.stale='yes';
do $$begin
 begin perform admin_student_requests('changes','','',0,10); raise exception 'stale session'; exception when insufficient_privilege then null; end;
end$$;
select 'student account queues PASS';
