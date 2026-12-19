-- Included inside the existing teacher_academic rollback transaction.
set local role authenticated;
do $$ declare slot uuid; begin
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 assert public.teacher_workspace()->'groups'->0->>'name'='Group B';
 assert jsonb_array_length(public.teacher_workspace()->'sessions')=1;
 assert public.teacher_homework_responses(tid(20))->0->>'response'='Practice';
 assert jsonb_array_length(public.teacher_workspace()->'courses')=0;
 assert public.change_teacher_hours(1,600,660);
 assert not public.change_teacher_hours(1,630,690);
 assert public.change_teacher_hours(1,660,690);
 assert not public.change_teacher_hours(2,690,620);
 slot:=(public.teacher_hours()->0->>'id')::uuid;
 assert slot is not null;
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert jsonb_array_length(public.teacher_workspace()->'groups')=0;
 assert public.teacher_homework_responses(tid(20)) is null;
 assert jsonb_array_length(public.teacher_workspace()->'courses')=1;
 assert public.teacher_hours(tid(2))='[]'::jsonb;
 assert not public.change_teacher_hours(null,null,null,slot);
 perform set_config('request.jwt.claim.sub',tid(99)::text,true);
 assert jsonb_array_length(public.teacher_hours(tid(2)))=2;
 perform set_config('request.jwt.claim.sub',tid(4)::text,true);
 assert public.teacher_workspace() is null;
 assert public.teacher_homework_responses(tid(20)) is null;
 assert not public.change_teacher_hours(1,600,660);
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 assert public.change_teacher_hours(null,null,null,slot);
 assert not public.change_teacher_hours(null,null,null,slot);
 assert not has_function_privilege('anon','public.teacher_workspace()','EXECUTE');
end $$;
reset role;
savepoint teacher_review;
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert teacher_assignment_write('review',tid(20),null,tid(4),p_feedback=>'Denied') is null;
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 assert teacher_assignment_write('review',tid(20),null,tid(4),p_feedback=>'Checked')=tid(20);
end $$;
reset role;
update public.course_enrollments set status='pending' where student_id=tid(4) and course_id=tid(10);
set local role authenticated;
do $$ begin
 assert teacher_homework_responses(tid(20)) is null;
 assert teacher_assignment_write('review',tid(20),null,tid(4),p_feedback=>'Denied') is null;
end $$;
reset role;
rollback to teacher_review;
