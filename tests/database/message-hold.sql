begin;
\if :{?connected_qa}
\else
\ir auto-group-setup.sql
\endif
do $$ declare a uuid:=md5('admin')::uuid; b uuid:=md5('reviewer')::uuid; t uuid:=md5('teacher')::uuid;
 g uuid:=md5('group')::uuid; thread_key uuid; token uuid:=gen_random_uuid(); m uuid;
begin
 assert not has_table_privilege('authenticated','liveschool_internal.held_messages','select');
 assert not has_function_privilege('anon','public.review_held_message(uuid,text,boolean)','execute');
 insert into public.chat_threads(kind,group_id) values('group',g) on conflict do nothing;
 select id into strict thread_key from public.chat_threads where group_id=g;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert not exists(select from messaging_case_assignees());
 begin perform assign_message_case(thread_key,a);assert false;exception when insufficient_privilege then null;end;
 m:=send_message(thread_key,token,'تواصل ٠١٠ ١٢٣٤ ٥٦٧٨');
 assert my_message_held(thread_key,token);
 assert send_message(thread_key,token,'Replacement')=m;
 assert not exists(select from chat_messages where id=m);
 assert not exists(select from in_app_notifications where source_id=m);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert exists(select from messaging_case_assignees() where id=b);
 assert not assign_message_case(thread_key,b);
 begin perform review_held_message(m,'Unauthorized');assert false;exception when insufficient_privilege then null;end;
 begin perform authorize_chat_review(a,true,'Self');assert false;exception when insufficient_privilege then null;end;
 assert authorize_chat_review(b,true,'Review duty');
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert jsonb_array_length(chat_review_queue())=1;
 assert chat_review_queue()::text not like '%تواصل%';
 assert review_held_message(m,'Contact filter') like 'تواصل%';
 assert review_held_message(m,'Contact not allowed',false)='saved';
 assert review_held_message(m,'Retry',true) is null;
 assert not exists(select from chat_messages where id=m);
 perform set_config('request.jwt.claim.sub',t::text,true);
 m:=send_message(thread_key,gen_random_uuid(),'Exercise 12345678');
 perform set_config('request.jwt.claim.sub',b::text,true);
 assert review_held_message(m,'Check exercise')='Exercise 12345678';
 assert review_held_message(m,'Verified exercise',true)='saved';
 assert exists(select from chat_messages where id=m and sender_id=t and body='Exercise 12345678');
 assert review_held_message(m,'Retry',false) is null;
 assert (select count(*)=2 from liveschool_internal.chat_review_events where subject=m);
 perform set_config('request.jwt.claim.sub',a::text,true);
 assert authorize_chat_review(b,false,'Duty ended');
end $$;
\if :{?connected_qa}
reset role;
commit;
\else
rollback;
\endif
select 'PASS held message isolation, delegated review, distinct decisions and audit';
