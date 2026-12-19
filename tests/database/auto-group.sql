begin;
\ir auto-group-setup.sql
do $$ declare s uuid:=md5('student')::uuid; b uuid:=md5('other')::uuid; g uuid:=md5('group')::uuid;
 c uuid:=md5('c')::uuid; a uuid:=md5('admin')::uuid; x uuid; y uuid; target uuid;
begin
 perform set_config('request.jwt.claim.sub',s::text,true);
 x:=finance_place_order(md5('bundle')::uuid,s,gen_random_uuid());
 begin perform approve_group_order(x); assert false; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 y:=finance_place_order(md5('bundle')::uuid,b,gen_random_uuid());
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert group_allocation_queue()->>'capacity'='10';
 assert set_group_capacity(7);
 assert approve_group_order(x) is null;
 insert into finance.claims(request_id,order_id,submitted_by,reference_code,state,confirmed_at)
 values(gen_random_uuid(),x,s,'first','confirmed',now()),(gen_random_uuid(),y,b,'second','confirmed',now());
 assert approve_group_order(x) is null;
 insert into course_enrollments(course_id,requester_id,student_id,status) values(c,s,s,'active'),(c,b,b,'active');
 insert into group_join_requests(group_id,student_id,fee_minor,status,expires_at) values(g,s,0,'reserved',now()+interval '1 hour');
 assert approve_group_order(x)=g;
 assert exists(select from group_join_requests where group_id=g and student_id=s and status='approved');
 assert approve_group_order(x)=g;
 begin perform approve_group_order(y); assert false; exception when invalid_parameter_value then assert sqlerrm='alternate_slot_required'; end;
 target:=approve_group_order(y,2,'12:00');
 assert target<>g and (select capacity from learning_groups where id=target)=7;
 assert (select count(*) from chat_threads where group_id=target)=1;
 assert (select count(*) from group_members where group_id=g)=1;
 assert (select count(*) from in_app_notifications where event_type='group_allocated')=4;
 assert (select accepted_minor from finance.group_allocations where order_id=y)=200;
 perform set_config('request.jwt.claim.sub',md5('teacher')::uuid::text,true);
 assert not set_group_capacity(40,g);
 assert jsonb_array_length(teacher_workspace()->'groups')=2;
 assert exists(select from jsonb_array_elements(teacher_workspace()->'groups') row
   where row->>'id'=target::text and row->>'member_count'='1' and row->>'capacity'='7'
   and row->>'weekday'='2' and row->>'course_title'='Math');
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert teacher_workspace() is null;
 perform set_config('request.jwt.claim.sub',a::text,true);
 insert into finance.offers(id,course,group_id,title,kind,price_minor,duration_days,available_from,published_at)
 values(md5('alternate')::uuid,c,target,'Alternate','single',200,30,now(),now());
 perform set_config('request.jwt.claim.sub',b::text,true);
 begin perform finance_place_order(md5('alternate')::uuid,b,gen_random_uuid()); assert false;
 exception when invalid_parameter_value then assert sqlerrm='existing_group_subscription'; end;
end $$;
-- Entitlements start at clock_timestamp(), after the approval statement's snapshot.
do $$ declare b uuid:=md5('other')::uuid; c uuid:=md5('c')::uuid; g uuid:=md5('group')::uuid; target uuid;
begin
 select group_id into strict target from finance.entitlements where student=b;
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert finance.access_allowed(b,c,target) and not finance.access_allowed(b,c,g);
 assert public.finance_learning_access(c);
end $$;
rollback;
