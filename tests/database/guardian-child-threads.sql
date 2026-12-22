do $legacy$
declare k uuid;
begin
 assert current_database()='qa85_connected';
 perform set_config('request.jwt.claim.sub',md5('parent')::uuid::text,true);
 k:=open_message_thread('academic',md5('c')::uuid,md5('teacher')::uuid);
 perform send_message(k,gen_random_uuid(),'Unassigned history');
 perform set_config('fixture.old_thread',k::text,false);
end $legacy$;
\ir ../../supabase/migrations/20261222032000_guardian_child_threads.sql
-- PA-10-01. The private cluster contains one real synthetic purchase and a second legacy enrollment.
begin;
do $qa$
declare
 u uuid:=md5('student')::uuid; sibling uuid:=md5('other')::uuid;
 p uuid:=md5('parent')::uuid; peer uuid:=gen_random_uuid(); t uuid:=md5('teacher')::uuid;
 c uuid:=md5('c')::uuid; g uuid:=md5('group')::uuid;
 h uuid; h2 uuid; h3 uuid; msg uuid; old_id uuid:=current_setting('fixture.old_thread')::uuid;
begin
 assert current_database()='qa85_connected';
 assert exists(select from liveschool_internal.unassigned_guardian_threads where thread_id=old_id);
 assert exists(select from public.chat_messages where thread_id=old_id);
 assert not has_table_privilege('authenticated','liveschool_internal.unassigned_guardian_threads','select');
 insert into auth.users(id,email,email_confirmed_at) values(peer,'peer.guardian@example.invalid',now());
 insert into public.profiles(user_id,display_name,status) values(peer,'Second guardian','active');
 insert into public.account_roles(user_id,role_code) values(peer,'parent');
 insert into public.guardian_links(guardian_id,student_id) values(p,sibling),(peer,u);
 insert into finance.legacy_access(student,course,group_id) values(sibling,c,null),(sibling,c,g);
 insert into public.course_enrollments(requester_id,student_id,course_id,status) values(sibling,sibling,c,'active');
 -- The last-seat fixture intentionally starts full. Allocate one additional synthetic seat.
 update public.learning_groups set capacity=capacity+1 where id=g;
 assert found;
 insert into public.group_members(group_id,student_id) values(g,sibling);
 perform set_config('request.jwt.claim.sub',p::text,true);
 set local role authenticated;
 assert not exists(select from messaging_thread_history(old_id,null,null));
 assert not exists(select from messaging_thread_list() where id=old_id);
 assert not can_submit_file(old_id);
 begin perform open_message_thread('academic',c,t);assert false;exception when insufficient_privilege then null;end;
 assert (select count(*)=2 from messaging_contact_list() where scope=c and counterpart=t and kind like 'guardian:%');
 h:=open_message_thread('guardian:'||u,c,t);
 h2:=open_message_thread('guardian:'||sibling,c,t);
 assert h<>h2 and h<>old_id and h2<>old_id;
 msg:=send_message(h,gen_random_uuid(),'Child one');
 reset role;
 grant usage on schema storage to authenticated;
 grant select on storage.objects to authenticated;
 insert into storage.objects(bucket_id,name) values('portal-private',t::text||'/'||md5('private-child')::uuid::text||'.pdf');
 set local role authenticated;
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert submit_portal_file(h,md5('private-child')::uuid,'For guardian',t::text||'/'||md5('private-child')::uuid::text||'.pdf');
 perform set_config('request.jwt.claim.sub',p::text,true);
 assert exists(select from thread_files(h,null,null));
 assert exists(select from storage.objects where name=t::text||'/'||md5('private-child')::uuid::text||'.pdf');
 assert not exists(select from thread_files(h2,null,null));
 assert not exists(select from messaging_thread_history(h2,null,null) where id=msg);
 perform set_config('request.jwt.claim.sub',peer::text,true);
 begin perform open_message_thread('guardian:'||sibling,c,t);assert false;exception when insufficient_privilege then null;end;
 assert not exists(select from messaging_thread_history(h,null,null));
 perform set_config('request.jwt.claim.sub',t::text,true);
 assert not exists(select from messaging_thread_history(old_id,null,null));
 assert open_message_thread('guardian:'||u,c,p)=h;
 assert open_message_thread('guardian:'||sibling,c,p)=h2;
 h3:=open_message_thread('guardian:'||u,c,peer);
 assert h3<>h and h3<>h2;
 perform set_config('request.jwt.claim.sub',peer::text,true);
 assert open_message_thread('guardian:'||u,c,t)=h3;
 reset role;
 update public.guardian_links set guardian_access=array['finance'] where guardian_id=p and student_id=u;
 perform set_config('request.jwt.claim.sub',p::text,true);
 set local role authenticated;
 assert not exists(select from messaging_thread_history(h,null,null));
 assert not exists(select from thread_files(h,null,null));
 assert not exists(select from storage.objects where name=t::text||'/'||md5('private-child')::uuid::text||'.pdf');
 assert not can_submit_file(h);
 begin perform send_message(h,gen_random_uuid(),'Revoked');assert false;exception when insufficient_privilege then null;end;
 assert open_message_thread('guardian:'||sibling,c,t)=h2;
 assert (select count(*)=1 from messaging_contact_list() where scope=c and counterpart=t and kind like 'guardian:%');
 reset role;
 delete from public.guardian_links where guardian_id=p and student_id=u;
 assert exists(select from public.chat_threads where id=h);
 set local role authenticated;
 assert not exists(select from messaging_thread_history(h,null,null));
 assert not exists(select from messaging_thread_list() where id=h);
 assert not exists(select from storage.objects where name=t::text||'/'||md5('private-child')::uuid::text||'.pdf');
 assert open_message_thread('guardian:'||sibling,c,t)=h2;
 reset role;
end $qa$;
rollback;
