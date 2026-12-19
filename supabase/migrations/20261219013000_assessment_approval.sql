begin;
set local lock_timeout='5s';
create or replace function public.exam_transition(p_version uuid,p_state text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams; v academic.versions; prior academic.versions; event_name text;
begin
  select e.* into x from academic.exams e join academic.versions w on w.exam=e.id where w.id=p_version for update of e;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin')
    or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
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
  if a.submitted_at is null or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin')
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

create or replace function public.exam_release_answers(p_exam uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare x academic.exams;
begin
  select * into x from academic.exams where id=p_exam for update;
  if not found or not liveschool_internal.messaging_active(auth.uid(),array['admin']) or not exists(
    select from academic.scopes sc where sc.actor=auth.uid() and sc.course=x.course and sc.permission='admin')
    or not academic.exam_responsible(x.id,null) then raise exception 'exam_denied' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended('academic.answer_reviews',0));
  if nullif(trim(p_reason),'') is null
    or exists(select 1 from academic.questions q join academic.versions base on base.id=q.version
      join academic.questions shared on shared.kind=q.kind and shared.prompt=q.prompt and shared.options=q.options and shared.answer_key @> q.answer_key and q.answer_key @> shared.answer_key
      join academic.versions other on other.id=shared.version
      where base.exam=x.id and other.exam<>x.id and (
        (other.state='published' and other.closes_at>clock_timestamp())
        or exists(select 1 from academic.attempts active where active.version=other.id and active.submitted_at is null)))
    or exists(select 1 from academic.attempts where exam=x.id and submitted_at is null)
    or exists(select 1 from academic.versions where exam=x.id and state<>'archived')
    or not exists(select 1 from academic.releases r join academic.attempts a on a.id=r.attempt where a.exam=x.id)
  then raise exception 'exam_answer_review_unavailable' using errcode='22023'; end if;
  insert into academic.answer_reviews(exam,actor) values(x.id,auth.uid()) on conflict do nothing;
  if found then
    insert into academic.audit(actor,action,subject,current_value,reason)
      values(auth.uid(),'answer_review_release',x.id,'true',trim(p_reason));
  end if;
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
    if not found or not academic.exam_responsible(x.id,null) or x.course<>p_course or x.group_id is distinct from p_group then raise exception 'exam_denied' using errcode='42501'; end if;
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
commit;
