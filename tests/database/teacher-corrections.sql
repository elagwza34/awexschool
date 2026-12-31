-- Apply only to the disposable onboarding fixture.
do $$ begin if current_database()<>'public_teacher_intake' or inet_server_addr()<>'127.0.0.1'::inet then raise exception 'wrong target'; end if; end $$;
alter table public.teacher_profile_changes add column bio text, add column qualification text, add column years smallint,
 add column teaching_method text, add column approved boolean;
\ir ../../supabase/migrations/20261231020000_targeted_teacher_corrections.sql
begin;
do $$
declare reviewer uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); other_id uuid:=gen_random_uuid();
 r uuid:=gen_random_uuid(); proposal uuid:=gen_random_uuid(); first_id bigint; second_id bigint; revision bigint; approved_id bigint; doc bigint;
begin
 insert into auth.users(id,email,email_confirmed_at) values(reviewer,'manager2@example.test',now()),(owner_id,'app2@example.test',now()),(other_id,'other2@example.test',now());
 insert into public.profiles(user_id,display_name,status) values(reviewer,'Admin','active'),(owner_id,'Applicant','active'),(other_id,'Other','active') on conflict do nothing;
 insert into public.account_roles values(reviewer,'admin'),(owner_id,'student'),(other_id,'student') on conflict do nothing;
 insert into public.teacher_applications(id,email,full_name,subject_id,details,requester_id,status)
 values(r,'a@example.test','Test teacher','math','{"grades":["primary-1"],"phone":"01000000000","qualification":"Initial","experience":2,"bio":"Original teaching biography","approach":"Practical exercises"}',owner_id,'accepted');
 insert into public.teacher_intake_records(kind,reference,actor,details,files) values('application',r,owner_id,'{}','{"cv":{"ext":"pdf","body":"test"}}');
 assert not has_function_privilege('authenticated','public.resubmit_teacher_target(uuid,boolean,text,bigint,jsonb,uuid)','execute');
 assert not has_function_privilege('anon','public.teacher_correction_state(uuid,boolean)','execute');
 assert not has_table_privilege('authenticated','liveschool_internal.teacher_corrections','select');
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 set local role authenticated;
 approved_id:=public.review_teacher_target(r,false,'phone',0,'approved','','');
 first_id:=public.review_teacher_target(r,false,'experience',0,'changes','Correct number','Full years');
 second_id:=public.review_teacher_target(r,false,'teaching',0,'changes','Give examples','');
 doc:=public.review_teacher_file(r,'cv',0,'replace','Better copy');
 begin perform public.review_teacher_file(r,'cv',doc,'approved','');raise exception 'missing replacement';exception when raise_exception then assert sqlerrm='replacement_required';end;
 begin perform public.review_teacher_target(r,false,'academic',first_id,'changes','overlap','');raise exception 'overlap';exception when raise_exception then assert sqlerrm='overlapping_correction';end;
 perform set_config('request.jwt.claim.sub',other_id::text,true);
 begin perform public.teacher_correction_state(r,false);raise exception 'read leak';exception when insufficient_privilege then null;end;
 begin perform public.review_teacher_target(r,false,'phone',approved_id,'approved','','');raise exception 'role leak';exception when insufficient_privilege then null;end;
 reset role;
 begin perform public.resubmit_teacher_target(r,false,'experience',first_id,'{"experience":3}',other_id);raise exception 'owner leak';exception when insufficient_privilege then null;end;
 begin perform public.resubmit_teacher_target(r,false,'experience',first_id,'{"experience":3,"phone":"100000000"}',owner_id);raise exception 'payload leak';exception when raise_exception then assert sqlerrm='invalid_submission';end;
 revision:=public.resubmit_teacher_target(r,false,'experience',first_id,'{"experience":3}',owner_id);
 begin perform public.resubmit_teacher_target(r,false,'experience',first_id,'{"experience":4}',owner_id);raise exception 'replayed';exception when raise_exception then assert sqlerrm='stale_correction';end;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);
 assert public.teacher_correction_state(r,false)#>>'{history,0,actor}' is null;
 assert public.teacher_correction_state(r,false)#>>'{values,experience}'='2';
 perform set_config('request.jwt.claim.sub',reviewer::text,true);
 assert public.teacher_correction_state(r,false)#>>'{history,0,proposed,experience}'='3';
 first_id:=public.review_teacher_target(r,false,'experience',revision,'changes','Try again','');
 revision:=public.resubmit_teacher_target(r,false,'experience',first_id,'{"experience":4}',owner_id);
 perform public.review_teacher_target(r,false,'experience',revision,'approved','','');
 assert public.teacher_correction_state(r,false)#>>'{values,experience}'='4';
 assert exists(select from liveschool_internal.teacher_corrections where id=approved_id and decision='approved');
 assert exists(select from liveschool_internal.open_corrections(r,false) where target='teaching');
 begin update public.teacher_applications set teacher_user_id=owner_id where id=r;raise exception 'activation';exception when raise_exception then assert sqlerrm='unresolved_teacher_correction';end;
 revision:=public.resubmit_teacher_target(r,false,'teaching',second_id,'{"bio":"Corrected academic biography","approach":"Guided practice sessions"}',owner_id);
 perform public.review_teacher_target(r,false,'teaching',revision,'approved','','');
 assert not exists(select from liveschool_internal.open_corrections(r,false));
 assert exists(select from liveschool_internal.evidence_events where id=doc and action='replace');
 assert exists(select from public.qa_notice where recipient=reviewer);
 assert exists(select from public.qa_notice where recipient=owner_id);
 insert into public.account_roles values(owner_id,'teacher');
 insert into public.teacher_profiles(user_id,full_name) values(owner_id,'Published teacher');
 insert into public.teacher_profile_changes(id,teacher_id,educational_name) values(proposal,owner_id,'Draft name');
 first_id:=public.review_teacher_target(proposal,true,'displayName',0,'rejected','Use educational name','');
 revision:=public.resubmit_teacher_target(proposal,true,'displayName',first_id,'{"displayName":"New teacher"}',owner_id);
 begin update public.teacher_profile_changes set reviewed_at=now(),approved=true where id=proposal;raise exception 'published';exception when raise_exception then assert sqlerrm='unresolved_teacher_correction';end;
 perform public.review_teacher_target(proposal,true,'displayName',revision,'approved','','');
 assert (select educational_name='New teacher' and reviewed_at is null from public.teacher_profile_changes where id=proposal);
 assert (select full_name='Published teacher' from public.teacher_profiles where user_id=owner_id);
end $$;
rollback;
\ir ../../supabase/migrations/20261231030000_teacher_stage_review.sql
\ir teacher-applicant-auth.sql
