begin;
set local lock_timeout='5s';
alter table academic.exams alter column course drop not null,
 add column remedial uuid references public.remedial_classes(id),
 add column phase text check(phase in ('initial','final')),
 add column template uuid references academic.bank(id),
 add constraint exam_context check((course is not null and remedial is null and phase is null and template is null)
 or (course is null and group_id is null and remedial is not null and phase is not null and template is not null)),
 add unique(remedial,phase);

create function academic.checkpoint(c uuid,u uuid,phase_name text)
returns table(attempt uuid,submitted timestamptz,released int,score numeric,maximum numeric,template uuid,graded boolean)
language sql stable security definer set search_path='' as $$
 select a.id,a.submitted_at,r.revision,r.score,r.maximum,x.template,
 a.submitted_at is not null and not exists(select from academic.questions q where q.version=a.version
 and not exists(select from academic.grade_history h where h.attempt=a.id and h.ordinal=q.ordinal))
 from academic.exams x join academic.attempts a on a.exam=x.id and a.student=u
 left join lateral (select * from academic.releases l where l.attempt=a.id order by revision desc limit 1) r on true
 where x.remedial=c and x.phase=phase_name order by a.started_at desc limit 1;
$$;
revoke all on function academic.checkpoint(uuid,uuid,text) from public,anon,authenticated;

create function public.prepare_remedial_pair(p_class uuid,p_template uuid,p_duration int,p_pass numeric,p_until timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare c public.remedial_classes; b academic.bank; phase_name text; k uuid; v uuid; item record;
begin
 select * into c from public.remedial_classes where id=p_class and teacher_id=auth.uid() and status in ('draft','scheduled','active') for update;
 if not found or not liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id) or p_duration is null or p_duration not between 1 and 1440
 or p_pass is null or p_pass not between 0 and 100 or p_until is null or not isfinite(p_until) or p_until<=clock_timestamp()
 or exists(select from academic.exams where remedial=p_class) then return false; end if;
 select * into b from academic.bank where id=p_template and author=auth.uid() for share;
 if not found or jsonb_array_length(b.questions) not between 1 and 200 then return false; end if;
 foreach phase_name in array array['initial','final'] loop
 insert into academic.exams(remedial,phase,template,created_by) values(c.id,phase_name,b.id,auth.uid()) returning id into k;
 insert into academic.versions(exam,revision,title,instructions,duration_seconds,attempt_limit,pass_percent,opens_at,closes_at)
 values(k,1,left((case when phase_name='initial' then 'تقييم قبلي · ' else 'تقييم بعدي · ' end)||c.name,160),b.title,p_duration*60,1,p_pass,clock_timestamp(),p_until)
 returning id into v;
   for item in select value as q,ordinality as n from jsonb_array_elements(b.questions) with ordinality loop
    insert into academic.questions(version,ordinal,kind,prompt,options,answer_key,scoring,points)
    values(v,item.n,item.q->>'kind',item.q->>'prompt',coalesce(item.q->'options','[]'),
      nullif(item.q->'answer_key','null'),coalesce(item.q->>'scoring',case when item.q->>'kind' in ('essay','short') then 'manual' else 'exact' end),
      (item.q->>'points')::numeric);
  end loop;
 end loop;
 insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
 select user_id,'operation_pending',v::text,v from public.account_roles where role_code='admin' and user_id<>auth.uid()
 and liveschool_internal.messaging_active(user_id,array['admin']) on conflict do nothing;
 return true;
end $$;

create or replace function academic.eligible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select liveschool_internal.messaging_active(p_student,array['student']) and (exists(
    select from academic.exams a join public.remedial_classes r on r.id=a.remedial
    where a.id=p_exam and r.status in ('scheduled','active') and finance.remedial_entitled(p_student,r.id)
    and (a.phase='initial' or (r.status='active' and exists(
     select from academic.checkpoint(r.id,p_student,'initial') i join public.class_sessions s
      on s.remedial_class_id=r.id and s.status='completed' and s.starts_at>=i.submitted
      where i.released is not null and s.ends_at<=clock_timestamp())
     and not exists(select from public.class_sessions s where s.remedial_class_id=r.id and s.status='scheduled'))))
    or exists (
    select 1 from academic.exams x join public.courses c on c.id=x.course

    where x.id=p_exam and c.status='published' and (x.group_id is not null or exists(select from public.course_enrollments e where e.course_id=c.id and e.student_id=p_student and e.status='active'))
      and finance.access_allowed(p_student,x.course,x.group_id)
      and (x.group_id is null or exists (
        select 1 from public.learning_groups g join public.group_members m on m.group_id=g.id
        where g.id=x.group_id and g.course_id=x.course and g.active and m.student_id=p_student
      ))
  ));
$$;
create or replace function academic.exam_responsible(p_exam uuid,p_student uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from academic.exams e where e.id=p_exam and (
   (e.remedial is not null and exists(select from public.remedial_classes c where c.id=e.remedial and
     ((liveschool_internal.messaging_active(auth.uid(),array['admin']) and liveschool_internal.remedial_allowed('edit') and auth.uid()<>e.created_by)
       or (c.teacher_id=auth.uid() and e.created_by=auth.uid() and liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id)))
     and (p_student is null or exists(select from public.remedial_memberships where class_id=c.id and student_id=p_student and removed_at is null))))
   or 
   (liveschool_internal.messaging_active(auth.uid(),array['admin']) and exists (
     select from academic.scopes sc where sc.actor=auth.uid() and sc.course=e.course and sc.permission='admin'))
   or (e.created_by=auth.uid() and academic.manage(e.course,e.group_id,auth.uid())
     and (p_student is null or academic.eligible(e.id,p_student)))
 ));
$$;
create or replace function public.exam_transition(p_version uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; v academic.versions; prior academic.versions; event_name text;
begin
  select e.* into x from academic.exams e join academic.versions w on w.exam=e.id where w.id=p_version for update of e;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or (x.remedial is null and not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin'))
    or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
  if x.remedial is not null and p_state<>'published' then raise insufficient_privilege; end if;
  select * into v from academic.versions where id=p_version;
  if exists(select 1 from academic.answer_reviews where exam=x.id) then raise exception 'exam_answer_review_frozen' using errcode='22023'; end if;
  if p_state='published' and v.state='draft' and v.closes_at>clock_timestamp() then
    perform pg_advisory_xact_lock(hashtextextended('academic.answer_reviews',0));
    if exists(select 1 from academic.questions q join academic.questions disclosed
        on q.kind=disclosed.kind and q.prompt=disclosed.prompt and q.options=disclosed.options and q.answer_key @> disclosed.answer_key and disclosed.answer_key @> q.answer_key
      join academic.versions pv on pv.id=disclosed.version join academic.answer_reviews reviewed on reviewed.exam=pv.exam
      where q.version=v.id)
    then raise exception 'exam_question_already_disclosed' using errcode='22023'; end if;
    if not exists(select 1 from academic.questions where version=v.id) or exists(
      select 1 from academic.questions q where q.version=v.id and (
        (q.kind in ('single','boolean','multiple') and (
          jsonb_array_length(q.options)<2 or (q.kind='boolean' and jsonb_array_length(q.options)<>2)
          or exists(select 1 from jsonb_array_elements(q.options) o where jsonb_typeof(o)<>'string')
          or case when jsonb_typeof(q.answer_key)='array' then
            jsonb_array_length(q.answer_key)=0 or (q.kind<>'multiple' and jsonb_array_length(q.answer_key)<>1)
            or (select count(distinct k) from jsonb_array_elements(q.answer_key) k)<>jsonb_array_length(q.answer_key)
            or exists(select 1 from jsonb_array_elements(q.answer_key) k where not exists(
              select 1 from generate_series(0,jsonb_array_length(q.options)-1) i where to_jsonb(i)=k
            ))
          else true end
        ))
        or (q.kind='short' and q.scoring='exact' and (jsonb_typeof(q.answer_key)<>'string' or length(trim(q.answer_key#>>'{}'))=0))
      )
    ) then raise exception 'exam_invalid_key' using errcode='22023'; end if;
    select * into prior from academic.versions where exam=x.id and state='published';
    event_name:=case when prior.id is not null and (prior.opens_at,prior.closes_at) is distinct from (v.opens_at,v.closes_at)
        then 'exam_rescheduled' else 'exam_published' end;
    update academic.versions set state='closed' where exam=x.id and state='published';
    update academic.versions set state='published' where id=v.id;
    perform liveschool_internal.notify_event(m.student_id,event_name,v.id::text,x.id) from public.remedial_memberships m
      where m.class_id=x.remedial and m.removed_at is null and academic.eligible(x.id,m.student_id);
    perform liveschool_internal.notify_event(e.student_id,event_name,v.id::text,x.id)
      from public.course_enrollments e where e.course_id=x.course and academic.eligible(x.id,e.student_id);
  elsif (p_state='closed' and v.state='published') or (p_state='archived' and v.state='closed') then
    update academic.versions set state=p_state where id=v.id;
  else raise exception 'exam_invalid_transition' using errcode='22023';
  end if;
end;
$$;
create or replace function public.exam_release(p_attempt uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare a academic.attempts; x academic.exams; previous academic.releases; latest jsonb;
        score numeric; maximum numeric; threshold numeric; next_revision integer;
begin
  select * into a from academic.attempts where id=p_attempt for update;
  select * into x from academic.exams where id=a.exam;
  if a.submitted_at is null or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or (x.remedial is null and not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin'))
    or not academic.exam_responsible(x.id,a.student) then raise exception 'exam_denied' using errcode='42501'; end if;
  select v.pass_percent into threshold from academic.versions v where v.id=a.version;
  select sum(h.points),sum(q.points),jsonb_agg(jsonb_build_object('ordinal',q.ordinal,'points',h.points,
    'maximum',q.points,'feedback',h.feedback,'grade_revision',h.revision) order by q.ordinal)
  into score,maximum,latest from academic.questions q
  left join lateral (select * from academic.grade_history g where g.attempt=a.id and g.ordinal=q.ordinal order by revision desc limit 1) h on true
  where q.version=a.version
  having count(*)=count(h.points) and count(*)>0;
  if not found then raise exception 'exam_grading_incomplete' using errcode='22023'; end if;
  select * into previous from academic.releases where attempt=a.id order by revision desc limit 1;
  if found and previous.details=latest then return previous.revision; end if;
  next_revision:=coalesce(previous.revision,0)+1;
  insert into academic.releases(attempt,revision,actor,score,maximum,passed,details)
    values(a.id,next_revision,auth.uid(),score,maximum,score*100>=threshold*maximum,latest);
  perform liveschool_internal.notify_learner(a.student,case when next_revision=1 then 'exam_result' else 'exam_corrected' end,
    a.id::text||':'||next_revision::text,a.exam);
  return next_revision;
end;
$$;
create or replace function public.exam_save_draft(p_exam uuid,p_course uuid,p_group uuid,p_settings jsonb,p_questions jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare x academic.exams; v uuid; item record;
begin
  if not academic.manage(p_course,p_group,auth.uid()) then raise exception 'exam_denied' using errcode='42501'; end if;
  if jsonb_typeof(p_questions) is distinct from 'array' or jsonb_array_length(p_questions) not between 1 and 200 or octet_length(p_questions::text)>600000 then
    raise exception 'exam_invalid_questions' using errcode='22023';
  end if;
  if p_exam is null then
    insert into academic.exams(course,group_id,created_by) values(p_course,p_group,auth.uid()) returning * into x;
  else
    select * into x from academic.exams where id=p_exam for update;
    if not found or not academic.exam_responsible(x.id,null) or x.remedial is not null or x.course is distinct from p_course or x.group_id is distinct from p_group then raise exception 'exam_denied' using errcode='42501'; end if;
  end if;
  if exists(select 1 from academic.answer_reviews where exam=x.id) then raise exception 'exam_answer_review_frozen' using errcode='22023'; end if;
  select id into v from academic.versions where exam=x.id and state='draft' order by revision desc limit 1 for update;
  if found then
    update academic.versions set title=p_settings->>'title',instructions=coalesce(p_settings->>'instructions',''),
      opens_at=(p_settings->>'opens_at')::timestamptz,closes_at=(p_settings->>'closes_at')::timestamptz,
      duration_seconds=(p_settings->>'duration_seconds')::integer,
      attempt_limit=coalesce((p_settings->>'attempt_limit')::integer,1),pass_percent=(p_settings->>'pass_percent')::numeric
      where id=v;
    delete from academic.questions where version=v;
  else
    insert into academic.versions(exam,revision,title,instructions,opens_at,closes_at,duration_seconds,attempt_limit,pass_percent)
    select x.id,coalesce(max(revision),0)+1,p_settings->>'title',coalesce(p_settings->>'instructions',''),
      (p_settings->>'opens_at')::timestamptz,(p_settings->>'closes_at')::timestamptz,
      (p_settings->>'duration_seconds')::integer,coalesce((p_settings->>'attempt_limit')::integer,1),(p_settings->>'pass_percent')::numeric
      from academic.versions where exam=x.id returning id into v;
  end if;
  for item in select value as q,ordinality as n from jsonb_array_elements(p_questions) with ordinality loop
    insert into academic.questions(version,ordinal,kind,prompt,options,answer_key,scoring,points)
    values(v,item.n,item.q->>'kind',item.q->>'prompt',coalesce(item.q->'options','[]'),
      nullif(item.q->'answer_key','null'),coalesce(item.q->>'scoring',case when item.q->>'kind' in ('essay','short') then 'manual' else 'exact' end),
      (item.q->>'points')::numeric);
  end loop;
  insert into public.in_app_notifications(recipient_id,event_type,event_key,source_id)
  select sc.actor,'exam_review_requested',v::text,v from academic.scopes sc
  where sc.course=p_course and sc.permission='admin' and sc.actor<>auth.uid()
  and liveschool_internal.messaging_active(sc.actor,array['admin']) on conflict do nothing;
  return v;
end;
$$;
create or replace function public.class_session_join_url(p_session uuid)
returns text language sql stable security definer set search_path='' as $$
  select m.join_url from public.session_meetings m
    join public.class_sessions s on s.id=m.session_id
    left join public.learning_groups g on g.id=s.group_id and g.active and g.teacher_id=s.teacher_id
  where s.id=p_session and s.status='scheduled'
    and (g.id is not null or exists(select 1 from public.remedial_classes c
      where c.id=s.remedial_class_id and c.status='active' and c.teacher_id=s.teacher_id))
    and statement_timestamp() < s.ends_at
    and ((liveschool_internal.executor_for(s.id,s.teacher_id)=auth.uid() and statement_timestamp() >= s.starts_at - interval '15 minutes' and liveschool_internal.messaging_active(auth.uid(),array['teacher']))
      or (statement_timestamp()>=s.starts_at and liveschool_internal.messaging_active(auth.uid(),array['student'])
        and (exists(select 1 from public.group_members gm where gm.group_id=g.id and gm.student_id=auth.uid() and finance.access_allowed(auth.uid(),g.course_id,g.id))
          or exists(select 1 from public.remedial_memberships rm
            where rm.class_id=s.remedial_class_id and rm.student_id=auth.uid() and rm.removed_at is null and finance.remedial_entitled(auth.uid(),rm.class_id) and exists(select from academic.checkpoint(rm.class_id,auth.uid(),'initial') i where i.released is not null)))
        and exists(select 1 from public.session_roster_entries r where r.session_id=s.id and r.student_id=auth.uid() and (r.enrolled_at is null or r.enrolled_at<=s.starts_at))));
$$;
create function academic.require_pair() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.teacher_id is distinct from old.teacher_id and exists(select from academic.exams where remedial=new.id)
 then raise exception 'review_assessment_assignment'; end if;
 if new.status is not distinct from old.status then return new; end if;
 if new.status in ('active','completed') and (select count(*) from academic.exams x join academic.versions v on v.exam=x.id where x.remedial=new.id and v.state='published')<>2
 then raise exception 'required_assessment_pair'; end if;
 if new.status='completed' and (not exists(select from public.remedial_memberships where class_id=new.id and removed_at is null) or
 exists(select from public.remedial_memberships m cross join (values('initial'),('final')) p(phase)
 where m.class_id=new.id and m.removed_at is null and not exists(
 select from academic.checkpoint(new.id,m.student_id,p.phase) a where a.released is not null and a.maximum>0)))
 then raise exception 'required_assessment_results'; end if;
 return new;
end $$;
create trigger require_remedial_evaluation before update of status,teacher_id on public.remedial_classes
for each row execute function academic.require_pair();

create function public.remedial_evaluations(p_view text,p_student uuid default null) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(q) order by q.title,q.name),'[]'::jsonb) from (
 select c.id,c.name title,m.student_id student,p.display_name name,
 case when p_view<>'family' then (select jsonb_agg(jsonb_build_object('version',v.id,'phase',x.phase,'state',v.state,'title',v.instructions)
 order by x.phase desc) from academic.exams x join academic.versions v on v.exam=x.id where x.remedial=c.id) end versions,
 to_jsonb(i) initial,to_jsonb(f) final,
 case when i.maximum=f.maximum and i.maximum>0 and i.template=f.template and f.submitted>i.submitted
 and i.released is not null and f.released is not null then round((f.score-i.score)*100/i.maximum,2) end difference
 from public.remedial_classes c
 left join public.remedial_memberships m on m.class_id=c.id and m.removed_at is null
 left join public.profiles p on p.user_id=m.student_id
 left join lateral academic.checkpoint(c.id,m.student_id,'initial') i on true
 left join lateral academic.checkpoint(c.id,m.student_id,'final') f on true
 where c.status<>'cancelled' and case p_view
 when 'teacher' then auth.uid()=c.teacher_id and liveschool_internal.qualified(auth.uid(),c.grade_id,c.subject_id)
 when 'admin' then liveschool_internal.messaging_active(auth.uid(),array['admin']) and liveschool_internal.remedial_allowed('edit')
 when 'family' then p_student=m.student_id and liveschool_internal.family_scope(auth.uid(),p_student)
 else false end) q;
$$;
revoke all on function academic.require_pair(),public.remedial_evaluations(text,uuid),public.prepare_remedial_pair(uuid,uuid,int,numeric,timestamptz) from public,anon;
grant execute on function public.remedial_evaluations(text,uuid),public.prepare_remedial_pair(uuid,uuid,int,numeric,timestamptz) to authenticated;
commit;
