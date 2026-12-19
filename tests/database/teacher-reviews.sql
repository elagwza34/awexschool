savepoint review_contract;
insert into public.session_roster_snapshots(session_id,source,captured_by) values(tid(30),'group',tid(2));
insert into finance.agreements(id,teacher,course,group_id,mode,fixed_minor,starts_at,created_by)
 values(tid(42),tid(2),tid(10),tid(11),'fixed',8900,now()+interval '5 days',tid(99));
set local role authenticated;
do $$ begin
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert teacher_session_marks(tid(30)) is null;
 assert not teacher_review_mark(tid(30),tid(4),'present','late','other');
 assert not teacher_accept_agreement(tid(42));
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 assert teacher_session_marks(tid(30))->0->>'status'='late';
 assert not has_function_privilege('authenticated','public.record_session_attendance(uuid,uuid,text)','execute');
 assert not teacher_review_mark(tid(30),tid(4),'present','late','');
 assert teacher_review_mark(tid(30),tid(4),'present','late','verified');
 assert not teacher_review_mark(tid(30),tid(4),'absent','late','stale');
 assert teacher_fixed_agreements()->0->>'fee'='8900';
 assert teacher_accept_agreement(tid(42));
 assert not teacher_accept_agreement(tid(42));
end $$;
reset role;
do $$ begin
 assert exists(select from session_attendance_events where session_id=tid(30) and correction_reason='verified');
 begin insert into finance.earnings(agreement,teacher,session_id,amount_minor,requested_by)
 values(tid(42),tid(2),tid(30),8900,tid(99)); assert false; exception when check_violation then null; end;
end $$;
rollback to review_contract;
