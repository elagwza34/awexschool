begin;
\ir auto-group-setup.sql
do $$ declare g uuid:=md5('group')::uuid; u uuid:=md5('student')::uuid; k uuid; j uuid;
begin
 insert into public.group_members(group_id,student_id,enrolled_at) values(g,u,now()-interval '3 days');
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert publish_group_homework(g,'Wrong','Denied',current_date+1,true) is null;
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 k:=publish_group_homework(g,'Strict','Submit on time',current_date+1,false);
 j:=publish_group_homework(g,'Allowed','May submit late',current_date+1,true);
 assert k is not null and j is not null;
 update course_assignments set due_on=current_date-2 where id in (k,j);
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin
 insert into course_assignment_submissions(assignment_id,student_id,response,submitted_at) values(k,u,'Past',now()-interval '3 days');
 raise exception 'late accepted';
 exception when insufficient_privilege then assert sqlerrm='assignment_closed'; end;
 insert into course_assignment_submissions(assignment_id,student_id,response,submitted_at) values(j,u,'Late',now()-interval '3 days');
 assert (select submitted_at>=now() from course_assignment_submissions where assignment_id=j);
end $$;
rollback;
select 'PASS group assignment late submission policy';
