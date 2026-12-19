-- Database contract only. The caller supplies the current synthetic run and teacher.
begin;
set local statement_timeout='10s';
set local lock_timeout='2s';
do $$
declare actor uuid; sid uuid; grade text; subject text;
begin
  select u.id,s.id into strict actor,sid from auth.users u
    join auth.sessions s on s.user_id=u.id
    join public.account_roles r on r.user_id=u.id and r.role_code='teacher'
    where u.id='__teacher__' and u.raw_app_meta_data->>'qa_run'='__run__'
    and u.email='lsqa-__run__-teacher@example.com' and u.created_at>now()-interval '1 hour'
    and u.banned_until is null;
  select g.id,s.id into strict grade,subject from public.grades g cross join public.subjects s
    where g.stage_id is not null order by g.id,s.id limit 1;
  insert into public.teacher_profiles(user_id,subject_id,full_name,onboarding_details)
    values(actor,subject,'Synthetic acceptance',jsonb_build_object('grades',jsonb_build_array(grade)));
  perform set_config('qa.grade',grade,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',actor,'role','authenticated','session_id',sid,'aal','aal1')::text,true);
end $$;
set local role authenticated;
do $$
declare edition uuid:=gen_random_uuid(); course uuid; class_id uuid:=gen_random_uuid();
  grade text:=current_setting('qa.grade');
  units jsonb:='[{"title":"QA Unit","lessons":[{"title":"QA Lesson","body":"Synthetic lesson text"}]}]';
begin
  perform public.require_assurance();
  units:=jsonb_set(units,'{0,lessons,0,asset}',to_jsonb('__teacher__/__run__.png'::text));
  course:=public.save_course_edition(edition,null,grade,'arabic','QA Draft Course','Synthetic draft description',units,false);
  if course is null or public.save_course_edition(edition,course,grade,'arabic','QA85 Submitted','Synthetic draft description',units,true) is distinct from course
  then raise exception 'draft edit'; end if;

  if public.teacher_propose_remedial(class_id,'QA synthetic class',grade,'group','Synthetic teaching plan','Synthetic learning objectives',current_date+5,current_date+9) is distinct from class_id
  then raise exception 'proposal'; end if;
end $$;
reset role;
do $$ begin
 if not exists(select from public.course_editions where author_id='__teacher__' and state='review' and title='QA85 Submitted' and units#>>'{0,lessons,0,asset}'='__teacher__/__run__.png') then raise exception 'missing submission'; end if;
end $$;
rollback;
select not exists(select from public.teacher_profiles where user_id='__teacher__')
 and not exists(select from public.courses where teacher_id='__teacher__')
 and not exists(select from public.remedial_classes where teacher_id='__teacher__') as clean;
