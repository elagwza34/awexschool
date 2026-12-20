-- SA-25. Only the second teaching assignment is a fixture prerequisite.
-- Qualification, allocation, enrollment and payment were exercised earlier in this cluster.
begin;
do $$ declare t uuid:=md5('teacher')::uuid; u uuid:=md5('student')::uuid;
 a uuid:=md5('admin')::uuid; c uuid:=current_setting('fixture.science')::uuid;
 h1 uuid; h2 uuid; m1 uuid; m2 uuid;
begin
 assert current_database()='qa85_connected';
 assert liveschool_internal.qualified(t,'p2','science');
 perform set_config('request.jwt.claim.sub',a::text,true);
 update learning_groups set teacher_id=t where course_id=c and active and teacher_id=md5('second teacher')::uuid;
 assert found;
 perform set_config('request.jwt.claim.sub',u::text,true);
 h1:=open_message_thread('academic',md5('c')::uuid,t);
 h2:=open_message_thread('academic',c,t);
 assert h1<>h2;
 assert open_message_thread('academic',c,t)=h2;
 begin perform open_message_thread('academic',c,md5('other')::uuid);assert false;
 exception when insufficient_privilege then null;end;
 begin perform open_message_thread('academic',c,md5('second teacher')::uuid);assert false;
 exception when insufficient_privilege then null;end;
 m1:=send_message(h1,gen_random_uuid(),'First context');
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert open_message_thread('academic',c,u)=h2;
 m2:=send_message(h2,gen_random_uuid(),'Second context');
 assert exists(select from messaging_thread_history(h1,null,null) where id=m1);
 assert not exists(select from messaging_thread_history(h1,null,null) where id=m2);
 perform set_config('request.jwt.claim.sub',u::text,true);
 assert exists(select from messaging_thread_history(h2,null,null) where id=m2);
 assert not exists(select from messaging_thread_history(h2,null,null) where id=m1);
 perform set_config('request.jwt.claim.sub',md5('other')::uuid::text,true);
 assert not exists(select from messaging_thread_history(h1,null,null));
 assert not exists(select from messaging_thread_history(h2,null,null));
end $$;
rollback;
select 'PASS SA-25 two enrolled subjects, scoped teacher and private conversations';
