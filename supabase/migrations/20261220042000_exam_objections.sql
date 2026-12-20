begin;
set local lock_timeout='4s';
alter table liveschool_internal.operational_requests drop constraint operational_requests_kind_check,
 add constraint operational_requests_kind_check check(kind in ('excuse','inquiry','termination','recommend','report','internal','shared','complaint','parent_review','transfer','attendance_review','learner_record','assessment_review'));

create table academic.objections(
 request uuid primary key references liveschool_internal.operational_requests,
 attempt uuid not null references academic.attempts,
 revision int not null, ordinal int not null, proposed numeric,
 endorsed boolean, escalated timestamptz, executed int,
 unique(attempt,revision),check((revision=0 and ordinal=0) or (revision>0 and ordinal>0)));
alter table academic.objections enable row level security;
revoke all on academic.objections from public,anon,authenticated;

create function public.ask_exam_review(p_attempt uuid,p_ordinal int,p_body text,p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a academic.attempts; k uuid; r academic.releases; t uuid;
begin
 if not coalesce(liveschool_internal.messaging_active(u,array['student']),false) or p_ordinal is null or p_ordinal<0
 or coalesce(length(trim(p_body)),0) not between 3 and 1000 then return false;end if;
 select * into a from academic.attempts where id=p_attempt and student=u for update;
 if not found then return false;end if;
 select created_by into t from academic.exams where id=a.exam;
 if t is null or not coalesce(liveschool_internal.messaging_active(t,array['teacher']),false) then return false;end if;
 select * into r from academic.releases where attempt=a.id order by revision desc limit 1;
 if p_ordinal=0 then
   if r.attempt is not null or not exists(select from academic.versions where id=a.version and state='published' and closes_at>clock_timestamp())
    or (a.submitted_at is null and a.deadline>clock_timestamp()) then return false;end if;
 elsif r.attempt is null or not exists(select from jsonb_array_elements(r.details) d where (d->>'ordinal')::int=p_ordinal) then return false;end if;
 if exists(select from academic.objections where attempt=a.id and revision=coalesce(r.revision,0)) then return false;end if;
 insert into liveschool_internal.operational_requests(actor,kind,resource,student,body,token)
 values(u,'assessment_review',a.id,u,trim(p_body),p_token) on conflict do nothing returning id into k;
 if k is null then return false;end if;
 insert into academic.objections(request,attempt,revision,ordinal) values(k,a.id,coalesce(r.revision,0),p_ordinal);
 perform liveschool_internal.notify_event(t,'operation_pending',k::text,k);
 return true;
end $$;

create function public.exam_review_list() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'title',v.title,'ordinal',b.ordinal,'at',o.submitted,
 'body',o.body,'decision',o.decision,'reply',o.reply,'note',o.teacher_note,'endorsed',b.endorsed,
 'escalated',b.escalated,'points',b.proposed,'original',q->'points','maximum',q->'maximum',
 'revision',b.revision,'executed',b.executed,'attempt',a.id) order by o.submitted desc),'[]'::jsonb)
 from academic.objections b join liveschool_internal.operational_requests o on o.id=b.request
 join academic.attempts a on a.id=b.attempt join academic.exams x on x.id=a.exam join academic.versions v on v.id=a.version
 left join academic.releases r on r.attempt=a.id and r.revision=b.revision
 left join lateral (select z q from jsonb_array_elements(r.details) z where (z->>'ordinal')::int=b.ordinal) j on true
 where (o.actor=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['student']))
 or (academic.exam_responsible(x.id,a.student) and ((x.created_by=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
 or ((b.endorsed or b.escalated is not null) and liveschool_internal.messaging_active(auth.uid(),array['admin']))))
$$;

create function public.assess_exam_review(p_request uuid,p_action text,p_points numeric,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; b academic.objections; a academic.attempts; u uuid:=auth.uid();
begin
 select * into o from liveschool_internal.operational_requests where id=p_request and kind='assessment_review' and reviewed is null for update;
 if not found then return false;end if;
 select * into strict b from academic.objections where request=o.id for update;
 select * into strict a from academic.attempts where id=b.attempt;
 if p_action='escalate' and o.actor=u and b.endorsed is false and b.escalated is null and liveschool_internal.messaging_active(u,array['student']) then
   update academic.objections set escalated=clock_timestamp() where request=o.id;
 elsif p_action in ('endorse','decline') and o.actor<>u and b.endorsed is null and liveschool_internal.messaging_active(u,array['teacher'])
 and academic.exam_responsible(a.exam,a.student) and exists(select from academic.exams where id=a.exam and created_by=u)
 and length(trim(p_reason)) between 3 and 500 then
   if p_action='endorse' and b.ordinal>0 and not exists(select from academic.releases r cross join lateral jsonb_array_elements(r.details) d
    where r.attempt=a.id and r.revision=b.revision and (d->>'ordinal')::int=b.ordinal and p_points between 0 and (d->>'maximum')::numeric
    and p_points=round(p_points,2) and p_points<>(d->>'points')::numeric) then return false;end if;
   update academic.objections set endorsed=p_action='endorse',proposed=case when p_action='endorse' and ordinal>0 then p_points end where request=o.id;
   update liveschool_internal.operational_requests set teacher_note=trim(p_reason),recommended_by=u,recommended_at=clock_timestamp() where id=o.id;
   perform liveschool_internal.notify_event(a.student,'academic_update',o.id::text,a.student);
   if p_action='decline' then return true;end if;
 else return false;end if;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',o.id::text,o.id from public.account_roles ar where role_code='admin'
 and liveschool_internal.messaging_active(user_id,array['admin']) and exists(select from academic.exams x where x.id=a.exam and
 ((x.remedial is null and exists(select from academic.scopes s where s.course=x.course and s.actor=user_id and s.permission='admin'))
 or (x.remedial is not null and exists(select from public.remedial_permissions h where h.user_id=ar.user_id and h.capability='edit')))) on conflict do nothing;
 return true;
end $$;
create function academic.apply_objection(o liveschool_internal.operational_requests,approved boolean,reason text)
returns void language plpgsql security definer set search_path='' as $$
declare b academic.objections; a academic.attempts; r academic.releases; n int; points numeric;
begin
 select * into strict b from academic.objections where request=o.id for update;
 select * into strict a from academic.attempts where id=b.attempt for update;
 if (b.endorsed is not true and b.escalated is null) or o.recommended_by=auth.uid()
 or not coalesce(academic.exam_responsible(a.exam,a.student),false) then raise insufficient_privilege;end if;
 if not approved then return;end if;
 select * into r from academic.releases where attempt=a.id order by revision desc limit 1;
 if b.revision<>coalesce(r.revision,0) then raise exception 'release_changed';end if;
 if b.ordinal>0 then
   if b.proposed is null or exists(select from jsonb_array_elements(r.details) d
     where (d->>'grade_revision')::int is distinct from (select max(revision) from academic.grade_history
       where attempt=a.id and ordinal=(d->>'ordinal')::int)) then raise exception 'grade_changed';end if;
   perform public.exam_grade_question(a.id,b.ordinal,b.proposed,trim(reason),trim(reason));
   n:=public.exam_release(a.id);
   if n<>b.revision+1 then raise exception 'publication_failed';end if;
 else
   perform 1 from academic.exams where id=a.exam for update;
   if not exists(select from academic.versions where id=a.version and state='published' and closes_at>clock_timestamp())
   or exists(select from academic.attempts where exam=a.exam and student=a.student and started_at>a.started_at)
   then raise exception 'window_or_attempt_changed'; end if;
   select coalesce(max(extra_attempts),0)+1 into n from academic.accommodations where exam=a.exam and student=a.student;
   perform public.exam_accommodate(a.exam,a.student,n,null,null,trim(reason));
 end if;
 update academic.objections set executed=n where request=o.id;
end $$;
revoke all on function academic.apply_objection(liveschool_internal.operational_requests,boolean,text) from public,anon,authenticated;

create function public.finalize_exam_review(p_request uuid,p_accept boolean,p_points numeric,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare b academic.objections; o liveschool_internal.operational_requests;
begin
 if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) or p_accept is null or coalesce(length(trim(p_reason)),0) not between 3 and 500 then return false;end if;
 select * into o from liveschool_internal.operational_requests where id=p_request and reviewed is null and kind='assessment_review' for update;
 if not found or o.actor=auth.uid() or o.recommended_by=auth.uid() then return false;end if;
 select * into strict b from academic.objections where request=o.id for update;
 if p_accept and b.ordinal>0 and b.escalated is not null then
   if not exists(select from academic.releases r cross join lateral jsonb_array_elements(r.details) d
    where r.attempt=b.attempt and r.revision=b.revision and (d->>'ordinal')::int=b.ordinal and p_points between 0 and (d->>'maximum')::numeric
    and p_points=round(p_points,2) and p_points<>(d->>'points')::numeric) then return false;end if;
   update academic.objections set proposed=p_points where request=o.id;
 end if;
 if not coalesce(public.decide_operation(o.id,p_accept,p_reason),false) then raise insufficient_privilege;end if;
 return true;
end $$;
revoke all on function public.finalize_exam_review(uuid,boolean,numeric,text),public.assess_exam_review(uuid,text,numeric,text),public.ask_exam_review(uuid,int,text,uuid),public.exam_review_list() from public,anon;
grant execute on function public.finalize_exam_review(uuid,boolean,numeric,text),public.assess_exam_review(uuid,text,numeric,text),public.ask_exam_review(uuid,int,text,uuid),public.exam_review_list() to authenticated;

do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='decide_operation') is distinct from '1eecea5de5fa37e178f8996e38404d0a' then raise exception 'definition drift';end if;end $$;
create or replace function public.decide_operation(p_id uuid,p_accept boolean,p_reply text) returns boolean
language plpgsql security definer set search_path='' as $$
declare o liveschool_internal.operational_requests; a uuid:=auth.uid(); stamp timestamptz:=clock_timestamp();
begin
 if not coalesce(liveschool_internal.has_active_role(a,array['admin']),false) or p_accept is null
 or p_reply is null or length(trim(p_reply)) not between 1 and 500 then return false; end if;
 select * into o from liveschool_internal.operational_requests where id=p_id and actor<>a and reviewed is null
 and kind<>'internal' and not (a=any(excluded_staff)) for update;
 if not found then return false; end if;
 if o.kind='excuse' and (o.teacher_note is null or o.recommended_by=a) then return false; end if;
 if o.kind='parent_review' and not coalesce(liveschool_internal.family_scope(o.actor,o.student),false) then return false; end if;
 if o.kind='assessment_review' then
   perform academic.apply_objection(o,p_accept,p_reply);
 elsif p_accept and o.kind='learner_record' then
   perform liveschool_internal.apply_student_record(o);
 elsif o.kind='attendance_review' then
   if a=o.recommended_by or not exists(select from liveschool_internal.mark_disputes where request=o.id and escalated is not null) then return false;end if;
   if p_accept then perform liveschool_internal.apply_mark_decision(o); end if;
 elsif p_accept and o.kind='transfer' then
   perform liveschool_internal.execute_transfer(o.id,o.student);
 elsif p_accept and o.kind='excuse' then
   perform 1 from public.class_sessions where id=o.resource and status='completed' for update;
   if not found or not coalesce(liveschool_internal.family_scope(o.actor,o.student),false) then return false; end if;
   update public.session_attendance set status='excused',marked_by=a,marked_at=stamp,teacher_reviewed_at=stamp
    where session_id=o.resource and student_id=o.student and status='absent';
   if not found then return false; end if;
   insert into public.session_attendance_events(session_id,student_id,previous_status,new_status,marked_by,marked_at,correction_reason)
    values(o.resource,o.student,'absent','excused',a,stamp,'Approved excuse '||o.id::text);
 elsif p_accept and o.kind='termination' then
   perform 1 from public.profiles where user_id=o.actor for update;
   if exists(select from jsonb_each_text(liveschool_internal.teacher_obligations(o.actor)) where key<>'unpaid' and value::bigint>0)
    or exists(select from public.courses c where c.teacher_id=o.actor)
    or exists(select from public.account_roles where user_id=o.actor and role_code<>'teacher')
    or not liveschool_internal.messaging_active(o.actor,array['teacher']) then return false; end if;
   insert into liveschool_internal.teacher_departures(teacher,request_id) values(o.actor,o.id);
   delete from public.account_roles where user_id=o.actor and role_code='teacher';
   if not found then raise exception 'Concurrent role change'; end if;
 elsif p_accept and o.kind in ('shared','report','recommend') then
   if not coalesce(liveschool_internal.teaches_member(o.actor,o.resource,o.student),false) then return false; end if;
 end if;
 update liveschool_internal.operational_requests set reviewer=a,reply=trim(p_reply),decision=p_accept,reviewed=stamp where id=o.id;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 values(o.actor,case when o.kind='assessment_review' then 'academic_update' when o.kind='attendance_review' then 'attendance_changed' when o.kind='shared' then 'operation_report' else 'operation_'||o.kind end,o.id::text,o.resource) on conflict do nothing;
 if p_accept and o.kind in ('shared','report','recommend','excuse') then
   insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
   select recipient,case when o.kind='excuse' then 'attendance_changed' else 'academic_update' end,o.id::text,o.student
    from (select o.student recipient union select guardian_id from public.guardian_links where student_id=o.student) q
    where recipient<>o.actor and liveschool_internal.family_scope(recipient,o.student) on conflict do nothing;
 end if;
 return true;
end $$;
do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='operation_history') is distinct from '9126191df3c8cba37905300856c0b348' then raise exception 'definition drift';end if;end $$;
create or replace function public.operation_history(p_view text,p_student uuid default null,p_resource uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'at',o.submitted,'body',o.body,
 'decision',o.decision,'reply',case when p_view<>'family' or o.kind in ('excuse','parent_review') then o.reply end,
 'recommendation',case when p_view in ('admin','executor','self') then o.teacher_note end,
 'actor',p.display_name,'learner',l.display_name,'reviewed',o.reviewed,
 'obligations',case when o.kind='termination' then liveschool_internal.teacher_obligations(o.actor) end,
 'original',d.original,'desired',d.desired,'escalated',d.escalated,
 'canChoose',o.kind='recommend' and o.student=auth.uid(),'choice',case when o.kind='recommend' and o.student=auth.uid() then
 (select choice from liveschool_internal.recommendation_actions where request=o.id order by id desc limit 1) end,
 'title',case when o.kind in ('excuse','attendance_review') then (select title from public.class_sessions where id=o.resource)
 when o.kind='complaint' then (select title from public.support_requests where id=o.resource)
 when o.kind='inquiry' then (select coalesce(s.title,c.title) from finance.earnings e join finance.agreements a on a.id=e.agreement
 join public.courses c on a.course=c.id left join public.class_sessions s on s.id=e.session_id where e.id=o.resource)
 else coalesce((select name from public.learning_groups where id=o.resource),(select name from public.remedial_classes where id=o.resource)) end)
 order by o.submitted desc,o.id),'[]'::jsonb)
 from liveschool_internal.operational_requests o join public.profiles p on p.user_id=o.actor
 left join public.profiles l on l.user_id=o.student
 left join liveschool_internal.mark_disputes d on d.request=o.id
 where o.kind<>'assessment_review' and case p_view
 when 'admin' then liveschool_internal.has_active_role(auth.uid(),array['admin']) and o.kind<>'internal' and (o.kind<>'attendance_review' or d.escalated is not null)
 and not (auth.uid()=any(o.excluded_staff))
 when 'self' then o.actor=auth.uid() and o.kind in ('transfer','attendance_review','learner_record') and liveschool_internal.messaging_active(auth.uid(),array['student'])
 when 'executor' then o.kind in ('excuse','attendance_review') and o.resource=p_resource and liveschool_internal.messaging_active(auth.uid(),array['teacher'])
 and exists(select from public.class_sessions s where s.id=o.resource and liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid()
 and liveschool_internal.teaches_member(auth.uid(),coalesce(s.group_id,s.remedial_class_id),o.student))
 when 'teacher' then o.actor=auth.uid() and liveschool_internal.messaging_active(auth.uid(),array['teacher']) and
 ((o.kind in ('termination','inquiry','complaint') and p_resource is null) or
 (o.kind in ('internal','shared','report','recommend') and o.resource=p_resource and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 when 'family' then o.student=p_student and liveschool_internal.family_scope(auth.uid(),p_student) and
 ((o.kind='parent_review' and o.actor=auth.uid()) or o.kind='excuse' or ((o.kind in ('shared','report','recommend') and o.decision is true)
 and liveschool_internal.teaches_member(o.actor,o.resource,o.student)))
 else false end
$$;
do $$ begin if (select md5(prosrc) from pg_proc where pronamespace='public'::regnamespace and proname='exam_accommodate') is distinct from 'fa7db726fcbb94fdc80ed4beec65fba0' then raise exception 'definition drift';end if;end $$;
create or replace function public.exam_accommodate(p_exam uuid,p_student uuid,p_extra integer,p_attempt uuid,p_deadline timestamptz,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; a academic.attempts; old_extra integer; closing timestamptz;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not academic.exam_responsible(x.id,p_student) then raise exception 'exam_denied' using errcode='42501'; end if;
  if nullif(trim(p_reason),'') is null or (p_extra is null and p_deadline is null) then raise exception 'exam_reason_required' using errcode='22023'; end if;
  if not academic.eligible(p_exam,p_student) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_exam::text||':'||p_student::text,0));
  if p_extra is not null then
    if not coalesce(liveschool_internal.messaging_active(auth.uid(),array['admin']),false) then raise insufficient_privilege;end if;
    select extra_attempts into old_extra from academic.accommodations where exam=p_exam and student=p_student;
    if p_extra<=coalesce(old_extra,0) then raise exception 'exam_invalid_extension' using errcode='22023'; end if;
    insert into academic.accommodations values(p_exam,p_student,p_extra)
      on conflict(exam,student) do update set extra_attempts=excluded.extra_attempts;
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
      values(auth.uid(),'extra_attempts',p_exam,jsonb_build_object('student',p_student,'extra',coalesce(old_extra,0)),
        jsonb_build_object('student',p_student,'extra',p_extra),trim(p_reason));
  end if;
  if p_deadline is not null then
    select * into a from academic.attempts where id=p_attempt and exam=p_exam and student=p_student for update;
    select closes_at into closing from academic.versions where id=a.version;
    if not found or a.submitted_at is not null or a.deadline<=clock_timestamp()
      or p_deadline<=a.deadline or p_deadline>closing then raise exception 'exam_invalid_extension' using errcode='22023'; end if;
    update academic.attempts set deadline=p_deadline where id=a.id;
    insert into academic.audit(actor,action,subject,previous,current_value,reason)
      values(auth.uid(),'deadline_extension',a.id,to_jsonb(a.deadline),to_jsonb(p_deadline),trim(p_reason));
  end if;
end;
$$;
commit;
