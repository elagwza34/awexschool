-- Run only at the end of the disposable intake fixture.
do $$ begin if current_database()<>'public_teacher_intake' or inet_server_addr()<>'127.0.0.1'::inet then raise exception 'wrong target'; end if; end $$;
alter table auth.users add column if not exists deleted_at timestamptz, add column if not exists last_sign_in_at timestamptz, add column if not exists phone text;
alter table public.profiles add column if not exists created_at timestamptz default now();
alter table public.teacher_applications add column if not exists created_at timestamptz default now();
alter table public.subjects add column if not exists name text;
alter table public.grades add column if not exists stage_id text;
create table if not exists public.teacher_profile_changes(id uuid,teacher_id uuid,phone text,created_at timestamptz,educational_name text,reviewed_at timestamptz);
create table public.stages(id text,name text);
update public.subjects set name='Mathematics' where id='math';
insert into public.stages values('primary','Primary');
update public.grades set stage_id='primary' where id='primary-1';
create function liveschool_internal.messaging_active(uuid,text[] default null) returns boolean language sql as $$
 select liveschool_internal.has_active_role($1,coalesce($2,array['student','admin'])) $$;
create table public.qa_notice(recipient uuid);
create function liveschool_internal.notify_event(uuid,text,text,uuid) returns void language sql as $$ insert into public.qa_notice values($1) $$;
create function public.review_teacher_application_as_admin(uuid,text) returns boolean language plpgsql as $$
 begin update public.teacher_applications set status=$2 where id=$1 and status='pending' and teacher_user_id is null;
 return found; end $$;
\ir ../../supabase/migrations/20261226010000_admin_people_reviews.sql
begin;
do $$
declare manager uuid:=gen_random_uuid(); learner uuid:=gen_random_uuid(); other_ref uuid:=gen_random_uuid(); ref uuid:=gen_random_uuid(); v bigint;
begin
 insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(manager,'admin@example.test',now(),'{"liveschool_role":"admin"}');
 insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values(learner,'learner@example.test',now(),'{"account_kind":"student"}');
 insert into public.teacher_applications(id,email,full_name,subject_id,details,requester_id) values(ref,'qa@example.test','مدرس تجريبي','math','{"phone":"01234567890","grades":["primary-1"]}',learner);
 insert into public.teacher_applications(id,email,full_name,subject_id,details,requester_id)
 values(other_ref,'other@example.test','Second applicant','science','{}',learner);
 assert not has_table_privilege('authenticated','liveschool_internal.teacher_review_events','select');
 assert not has_function_privilege('anon','public.admin_review_history(uuid[])','execute');
 insert into public.profiles(user_id,display_name,status) values(manager,'QA Admin','active'),(learner,'QA Student','active')
 on conflict(user_id) do update set status='active';
 insert into public.account_roles values(manager,'admin'),(learner,'student') on conflict do nothing;
 perform set_config('request.jwt.claim.sub',learner::text,true);
 set local role authenticated;
 begin perform public.admin_people_rows('student');raise exception 'directory leaked';exception when insufficient_privilege then null;end;
 begin perform public.save_teacher_review(ref,1,'approved','',0);raise exception 'unauthorized';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',manager::text,true);
 assert (select count(*)=1 from public.admin_people_rows('applications','مدرس','pending','primary','math'));
 assert not exists(select from public.admin_people_rows('reviews'));
 assert (select count(*)=1 from public.admin_people_rows('applications','Mathe'));
 assert (select count(*)=1 from public.admin_people_rows('applications','123456'));
 assert (select count(*)=1 from public.admin_people_rows('student','learner@'));
 begin perform public.save_teacher_review(ref,0,'rejected','',0);raise exception 'no reason';exception when invalid_parameter_value then null;end;
 begin perform public.save_teacher_review(ref,7,'approved','',0);raise exception 'bad step';exception when invalid_parameter_value then null;end;
 v:=public.save_teacher_review(ref,2,'reviewing','private',0);
 perform public.save_teacher_review(ref,2,'approved','',v);
 begin perform public.save_teacher_review(ref,2,'approved','',v);raise exception 'duplicate';exception when raise_exception then if sqlerrm<>'stale_review' then raise;end if;end;
 perform public.save_teacher_review(ref,1,'information','public note',0);
 assert not exists(select from public.my_teacher_information(ref));
 assert (select count(*)=3 from public.admin_review_history(array[ref]));
 perform set_config('request.jwt.claim.sub',learner::text,true);
 assert (select count(*)=1 and max(note)='public note' from public.my_teacher_information(ref));
 perform set_config('request.jwt.claim.sub',manager::text,true);
 perform public.save_teacher_review(other_ref,0,'rejected','Missing requirements',0);
 begin perform public.save_teacher_review(other_ref,1,'approved','',0);raise exception 'closed step changed';exception when raise_exception then if sqlerrm<>'closed' then raise;end if;end;
 begin perform public.save_teacher_review(ref,5,'approved','',0);raise exception 'premature';exception when raise_exception then if sqlerrm<>'agreement_pending' then raise;end if;end;
 perform public.save_teacher_review(ref,0,'accepted','',0);
 begin perform public.save_teacher_review(ref,0,'accepted','',0);raise exception 'duplicate acceptance';exception when raise_exception then if sqlerrm<>'stale_review' then raise;end if;end;
 reset role;
 assert (select status='accepted' and teacher_user_id is null from public.teacher_applications where id=ref);
 assert (select count(*)=1 from public.qa_notice where recipient=learner);
end $$;
rollback;
