savepoint message_intervals;
do $$ declare t uuid; begin
 select id into strict t from public.chat_threads where group_id=tid(11);
 assert exists(select from public.chat_threads where remedial_class_id=tid(15));
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 perform public.send_message(t,gen_random_uuid(),'First');
 delete from public.group_members where group_id=tid(11) and student_id=tid(4);
 perform public.send_message(t,gen_random_uuid(),'Gap');
 perform set_config('request.jwt.claim.sub',tid(4)::text,true);
 assert (select count(*) from public.messaging_thread_history(t,null,null))=1;
 begin perform public.send_message(t,gen_random_uuid(),'Denied'); assert false; exception when insufficient_privilege then null; end;
 insert into group_members(group_id,student_id) values(tid(11),tid(4));
 perform set_config('request.jwt.claim.sub',tid(2)::text,true);
 perform public.send_message(t,gen_random_uuid(),'After');
 perform set_config('request.jwt.claim.sub',tid(4)::text,true);
 assert (select count(*) from public.messaging_thread_history(t,null,null))=2;
 assert (select unread from public.messaging_thread_list() where id=t)=2;
 assert not exists(select from public.messaging_thread_history(t,null,null) where body='Gap');
end $$;
set local role authenticated;
do $$ begin
 assert (select count(*) from public.chat_messages)=2;
 perform set_config('request.jwt.claim.sub',tid(1)::text,true);
 assert not exists(select from public.chat_messages);
end $$;
reset role;
rollback to message_intervals;
